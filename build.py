"""Build both Foundry downloads without reading any live pack data."""
import json, os, re, sys, zipfile
from pathlib import Path

os.chdir(Path(__file__).resolve().parent)
repo = os.environ.get("GITHUB_REPOSITORY") or sys.argv[1]
if not re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9_.-]+", repo):
    raise ValueError("Expected owner/repository")
base = "https://github.com/" + repo
output = Path("dist")
output.mkdir(exist_ok=True)
main = Path("beyond-quick-import")
library = Path("quick-imports-library")
def read(folder):
    data = json.loads((folder/"module.json").read_text())
    assert data["id"] == folder.name
    assert re.fullmatch(r"\d+\.\d+\.\d+", data["version"])
    return data

app, lib = read(main), read(library)
tag = "v" + app["version"]
latest = base + "/releases/latest/download/"
release = base + "/releases/download/" + tag + "/"
req = app["relationships"]["requires"][0]
assert req["id"] == lib["id"]
req["manifest"] = latest + "library.json"
for folder, data, filename in [(main, app, "module.json"), (library, lib, "library.json")]:
    archive = folder.name + ".zip"
    data.update(url=base, manifest=latest+filename, download=release+archive)
    raw = json.dumps(data, indent=2) + "\n"
    (output/filename).write_text(raw)
    with zipfile.ZipFile(output/archive,"w",zipfile.ZIP_DEFLATED) as z:
        z.writestr("module.json", raw)
        z.write("LICENSE")
        if folder == main:
            z.mkdir("imgs/")
            for path in [*sorted(main.glob("*.mjs")), main/"imgs/README.txt", main/"Example.txt", main/"Ability-Test.txt"]:
                z.write(path,path.relative_to(main))
        else:
            for pack in data["packs"]:
                z.mkdir(pack["path"]+"/")
    with zipfile.ZipFile(output/archive) as z:
        assert z.testzip() is None and json.loads(z.read("module.json")) == data
        if folder == library:
            assert set(z.namelist()) == {"module.json","LICENSE","packs/items/","packs/monster/"}
        else:
            assert all(file in z.namelist() for file in data["esmodules"])
print(tag)
