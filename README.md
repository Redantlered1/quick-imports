# Quick Imports

GM tools for importing monster stat blocks and items into Foundry VTT 14 using D&D 5e. Developed with dnd5e 6.1.1.

## Install

Open the [latest release](https://github.com/Redantlered1/quick-imports/releases/latest) and copy the link to the module.json asset. In Foundry Setup, open Add-on Modules, choose Install Module, paste the manifest URL and install. Accept Quick Imports - Library when prompted. If needed, install the library separately using the library.json release asset. Enable both modules in your world.

DDB Importer is optional for direct D&D Beyond imports and requires its own setup and access. Pasting text works independently. Only import content you have permission to use. Keep account credentials out of this repository.

## Use

Open Actors → Quick Import Monster or Items → Quick Import Item. Paste the text, preview the result and check the fields before saving. For portraits, right-click the image, choose Copy Image and paste into the dialog. The prototype token uses the portrait by default. A blocked image download can be replaced by pasting the picture itself.

The Monster and Items packs are shared across enabled worlds on the same host. Reimporting a monster updates a single matching pack entry by D&D Beyond ID or name. Full imports replace manual changes to features and stats. Select Update art only to keep stats intact. World duplicates are skipped. Review imported automation before play.

## Protect your data

With Foundry stopped, back up Data/modules/quick-imports-library, Data/modules/beyond-quick-import/imgs and Data/quick-imports-art before updating or changing hosts. An importer update can remove images inside the module directory. Restore them at the same paths. Never reinstall the empty library over populated packs. Copy your populated library and artwork separately when migrating to Sqyre. Releases include empty packs only.

## Publishing

Use a clean source checkout. Keep your live Foundry data outside this repository. Push the repository contents to the main branch with GitHub Actions enabled. The Release Quick Imports workflow uses the repository name to generate URLs, builds two separate ZIPs and publishes a release for each new importer version. The workflow summary contains the stable Foundry manifest URL. Public repositories allow unauthenticated downloads. Private release assets require GitHub access.

For a new release, update the importer version in module.json and main.mjs before pushing. Keep the storage module version unchanged unless a migration has been planned. Existing releases are skipped. For a local build run `python3 build.py OWNER/REPOSITORY` with Python 3.11 or later. Generated files go into dist.

## License

[MIT](LICENSE) © 2026 Redantlered1. Both release archives include this license.

## NPC spells in 0.10.0

Paste a fresh monster stat block including Spellcasting, At Will and N/Day Each lines. Check the preview and import. Open the NPC spell list and cast the individual spells. The Spellcasting feature retains the original text. Quick Imports looks for matching spell items in the 2024 system pack, then the legacy pack and other visible Item packs. Missing spells and shared daily pools may need manual setup. Cancel at the warning to preserve an existing entry.

Reimport from pasted text to upgrade an older pack entry. Existing world actors stay unchanged. To test a fresh world actor, give the preview a unique name and select World only. Back up customized entries before replacing them.

## Monster Features in 0.11.0

Pasted NPCs look up matching names in the D&D 5e Monster Features pack and then the legacy SRD pack. No extra module is required. Preview labels show when an icon alone was copied, an existing parsed activity matched, or an activity was adapted. Supported templates include simple utility actions, healing and Legendary Resistance. Review the card before use. Imported healing needs manual activation.

Parsed attacks, saves and custom actions keep their own numbers and links. Ambiguous or unsupported templates can remain text only. The importer does not copy arbitrary effects or execute template macros. Existing actors and artwork-only updates are unaffected.
