# Rekordbox XML Format & Safety Rules

## Supported Structure (`DJ_PLAYLISTS`)
Rekordbox imports/exports `rekordbox.xml` using the `DJ_PLAYLISTS` root element:
- `<PRODUCT Name="rekordbox" Version="..." Company="AlphaTheta/Pioneer DJ"/>`
- `<COLLECTION Entries="N">` containing `<TRACK TrackID="..." Name="..." Artist="..." Genre="..." TotalTime="..." AverageBpm="..." Tonality="..." Location="file://localhost/..."/>`
  - Optional `<TEMPO Inizio="..." Bpm="..." Metro="4/4" Battito="1"/>` (beat grid)
  - Optional `<POSITION_MARK Name="..." Type="0" Start="..." Num="0"/>` (hot cues / memory cues)
- `<PLAYLISTS><NODE Type="0" Name="ROOT"><NODE Type="1" Name="Playlist" KeyType="0" Entries="M"><TRACK Key="..."/></NODE></NODE></PLAYLISTS>`

## Mandatory Safety Protocol
1. Never read/write Rekordbox's internal `master.db` SQLite database directly.
2. Never overwrite an existing exported XML file in-place; create a `.bak.<timestamp>.xml` backup before any export.
3. Preserve `<TEMPO>` and `<POSITION_MARK>` children from imported tracks when re-exporting.
4. Report any unsupported attributes or nested nodes explicitly during import.
5. Validate exported XML structure (root tag, unique TrackIDs, valid `file://localhost/` URI encoding, valid playlist `Key` references).
6. Require explicit `--approve` (or UI confirmation) before writing the final XML export, then instruct the user to load it via **Rekordbox Preferences → Advanced → Database → rekordbox xml** and import playlists from the sidebar.
