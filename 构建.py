"""Bundle locally, without Node, package managers, CDNs or a local web server."""
from pathlib import Path
import base64, json, hashlib, re
root=Path(__file__).resolve().parent
asset=root/"assets"
def text(name):return (root/name).read_text(encoding="utf8")
def b64(path):return base64.b64encode(path.read_bytes()).decode("ascii")
def data(p):
    mime={".mp3":"audio/mpeg",".wav":"audio/wav",".jpg":"image/jpeg",".png":"image/png"}[p.suffix]
    return "data:"+mime+";base64,"+b64(p)
def bundle(name,scripts,payload):
    photos={p.stem:data(p) for p in sorted(asset.glob("*.jpg"))}
    payload.update(images=photos,license=text("vendor/LICENSES.txt"),sources=text("来源.md"))
    page=text("src/index.html")
    page=page.replace("<!--style-->", "<style>\n"+text("src/style.css")+"\n</style>")
    linked=[text("vendor/"+s+".js") for s in scripts+["icons"]]
    raw=json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace("<",r"\u003c")
    code=linked+["const DATA="+raw+";",text("src/app.js")]
    for s in code:
        if "</script" in s.lower():raise ValueError("script terminator found")
    page=page.replace("<!--bundle-->", "\n".join("<script>\n"+s+"\n</script>" for s in code))
    result=root/(name+".html")
    result.write_text(page,encoding="utf8",newline="\n")
    print(result.name,len(result.read_bytes()),hashlib.sha256(result.read_bytes()).hexdigest())
library=json.loads(text("assets/library.json"))
for x in library:
    p=asset/x["file"]
    assert hashlib.sha256(p.read_bytes()).hexdigest()==x["sha256"]
    x["audio"]=data(p)
bundle("鲸听",["fft","wavesurfer.min"],dict(library=library))
