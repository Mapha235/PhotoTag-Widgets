## Apple Shortcuts URL Parameters

| Parameter | Description | Examples |
| --- | --- | --- |
| `tpl` | Active template | `tasks`, `status`, `qr`, `ice`, `photo`, `test` |
| `slot` | Target tag slot (validated) | `1`, `2` |
| `pageNum` | Show Roman numeral slot indicator (`I` / `II`) | `1` (on), `0` (off) |
| `pagePos` | Slot indicator corner (when `pageNum=1`) | `top-left`, `top-right`, `bottom-left`, `bottom-right` |
| `title`, `date`, `foot` | Tasks header/date/footer | `TODAY`, `DEC 26`, `FOCUS` |
| `theme` | Case-insensitive banner theme (validated per tab) | Tasks/QR/ICE: `black` \| `red` \| `yellow`; Status also supports `poster` |
| `t1`–`t4`, `d1`–`d4`, `hot1`–`hot4` | Task text, done (`1`), priority (`1`); works even if `t1` is empty | `t2=Buy+milk&d2=0&hot2=1` |
| `banner`, `head`, `sub` | Status/QR/ICE fields | `IN+MEETING`, `STANDUP`, `Room+4B` |
| `mode` | QR/ICE display mode (takes precedence over `tpl=ice` / `phone`) | `qr`, `text` |
| `qr`, `phone`, `line2`, `addr`, `med`, `name` | QR payload and ICE text card fields | `qr=tel:+491510000000`, `phone=+49+151+00000000` |

> Note: Select values (`slot`, `pagePos`, `theme`) are trimmed, matched case-insensitively, and ignored if invalid so they never silently blank out a dropdown. Custom uploaded image blobs are not embedded in shortcut URLs.