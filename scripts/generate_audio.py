#!/usr/bin/env python3
"""Generate public MP3 narration for free articles with Silero CIS Base (MIT model license)."""
import argparse, hashlib, html, json, os, re, subprocess, tempfile, urllib.parse, urllib.request
from html.parser import HTMLParser
from pathlib import Path
import numpy as np
import omegaconf  # Required by the Silero torch.hub loader
import torch
from scipy.io import wavfile

ROOT=Path(__file__).resolve().parents[1]
AUDIO_DIR=ROOT/"audio"
API="https://zfjkwdmfhbyohdmqogvp.supabase.co/rest/v1"
KEY=os.environ.get("SUPABASE_PUBLISHABLE_KEY","sb_publishable_tMdL5NeAF9g2ikjt_LFNSg_wzvDm37e")
MODEL="v5_cis_base_nostress"
SAMPLE_RATE=48000
VOICES=("ru_bogdan","ru_dmitriy")
VOICE_STYLE="danones-post-host-v1"

class TextExtractor(HTMLParser):
    BLOCK={"p","div","h1","h2","h3","h4","li","blockquote","br","section","tr"}
    SKIP={"script","style","svg","noscript"}
    def __init__(self):
        super().__init__(convert_charrefs=True); self.parts=[]; self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in self.SKIP: self.skip+=1
        elif not self.skip and tag in self.BLOCK: self.parts.append("\n")
    def handle_endtag(self,tag):
        if tag in self.SKIP and self.skip: self.skip-=1
        elif not self.skip and tag in self.BLOCK: self.parts.append("\n")
    def handle_data(self,data):
        if not self.skip: self.parts.append(data)

def extract_text(markup):
    parser=TextExtractor(); parser.feed(markup or "")
    text=html.unescape(" ".join(parser.parts))
    text=re.sub(r"[ \t\r\f\v]+"," ",text)
    text=re.sub(r" *\n *","\n",text)
    return re.sub(r"\n{3,}","\n\n",text).strip()

def fetch_articles():
    query=urllib.parse.urlencode({"select":"slug,title,access,status,article_bodies(body_html)","status":"eq.published","access":"eq.free","order":"published_at.desc","limit":"1000"})
    request=urllib.request.Request(API+"/articles?"+query,headers={"apikey":KEY,"Authorization":"Bearer "+KEY,"Accept":"application/json"})
    with urllib.request.urlopen(request,timeout=40) as response: payload=json.loads(response.read().decode("utf-8"))
    return [row for row in payload if re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*",row.get("slug",""))]

def body_html(row):
    body=row.get("article_bodies") or {}
    if isinstance(body,list): return body[0].get("body_html","") if body else ""
    if isinstance(body,dict): return body.get("body_html","")
    return ""

def split_text(text,limit=280):
    sentences=re.split(r"(?<=[.!?…])\s+",text); chunks=[]; current=""
    for sentence in sentences:
        sentence=sentence.strip()
        if not sentence: continue
        while len(sentence)>limit:
            cut=sentence.rfind(" ",0,limit)
            if cut<80: cut=limit
            piece,sentence=sentence[:cut].strip(),sentence[cut:].strip()
            if current: chunks.append(current); current=""
            if piece: chunks.append(piece)
        if current and len(current)+len(sentence)+1>limit: chunks.append(current); current=sentence
        else: current=(current+" "+sentence).strip()
    if current: chunks.append(current)
    return chunks

def to_numpy(audio):
    if hasattr(audio,"detach"): audio=audio.detach().cpu().numpy()
    arr=np.asarray(audio,dtype=np.float32).reshape(-1)
    if arr.size==0: raise RuntimeError("Silero returned an empty audio segment")
    return np.clip(arr,-1.0,1.0)

def render_voice(model,text,voice,output):
    pieces=[]; silence=np.zeros(int(SAMPLE_RATE*0.16),dtype=np.float32)
    for index,chunk in enumerate(split_text(text),1):
        with torch.inference_mode(): audio=model.apply_tts(text=chunk,speaker=voice,sample_rate=SAMPLE_RATE)
        pieces.append(to_numpy(audio)); pieces.append(silence)
        print(f"  {voice}: chunk {index}")
    waveform=np.concatenate(pieces); output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as temp_dir:
        wav_path=Path(temp_dir)/"narration.wav"
        wavfile.write(str(wav_path),SAMPLE_RATE,waveform)
        subprocess.run(["ffmpeg","-y","-hide_banner","-loglevel","error","-i",str(wav_path),"-vn","-codec:a","libmp3lame","-b:a","96k","-ar",str(SAMPLE_RATE),str(output)],check=True)
    return output.stat().st_size

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--slug",default="")
    parser.add_argument("--force",action="store_true")
    args=parser.parse_args()
    torch.set_num_threads(4)
    rows=fetch_articles()
    if args.slug:
        rows=[row for row in rows if row["slug"]==args.slug]
        if not rows: raise SystemExit("No published free article found for slug: "+args.slug)
    AUDIO_DIR.mkdir(parents=True,exist_ok=True); model=None; generated=skipped=0
    for row in rows:
        text=extract_text((row.get("title") or "")+"\n\n"+body_html(row))
        if len(text)<80: print("Skip short/empty article:",row["slug"]); continue
        digest=hashlib.sha256((VOICE_STYLE+"\n"+MODEL+"\n"+text).encode("utf-8")).hexdigest()
        for voice in VOICES:
            target=AUDIO_DIR/f"{row['slug']}-{voice}.mp3"
            manifest=AUDIO_DIR/f"{row['slug']}-{voice}.json"
            try: old=json.loads(manifest.read_text(encoding="utf-8")) if manifest.exists() else {}
            except Exception: old={}
            if not args.force and target.exists() and old.get("sha256")==digest: skipped+=1; continue
            if model is None:
                print("Loading Silero",MODEL)
                model,_=torch.hub.load(repo_or_dir="snakers4/silero-models",model="silero_tts",language="ru",speaker=MODEL,trust_repo=True)
                model.to(torch.device("cpu"))  # Silero CIS wrapper has no eval() method
            print("Generating:",row["slug"],voice)
            size=render_voice(model,text,voice,target)
            manifest.write_text(json.dumps({"slug":row["slug"],"voice":voice,"model":MODEL,"license":"MIT (Silero CIS Base)","sample_rate":SAMPLE_RATE,"sha256":digest,"bytes":size},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
            generated+=1
    print(f"Done. Generated tracks: {generated}; unchanged tracks: {skipped}")

if __name__=="__main__": main()
