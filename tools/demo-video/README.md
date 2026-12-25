# The demo video and the pictures

`make.sh` records ActionBar in the test desktop (`tests/desktop`, GNOME as Fedora ships it) and writes the video of the
website (`pages/media/demo.mp4`), its first picture, the README's version (`docs/media/demo.webp`) and the pictures in
`docs/screenshots`. Everything in it is the real thing: real apps, driven by a pointer. Record it again when the bar
looks different.

- `scenes.js`: what happens, one scene after the other. It runs six times slower than in the video, because the
  desktop has no graphics card; played at normal speed that gives a steady 60 pictures a second.
- `capture.py`: takes the pictures through GNOME's own screen recording.
- `cut.py`: puts the scenes together, with the captions and the last card. `cut.py WORK REPOSITORY --look` only makes a
  sheet of small pictures, to check a change in seconds.

```sh
docker build -t actionbar-fedora -f tests/desktop/Dockerfile.fedora tests/desktop
sudo apt-get install ffmpeg librsvg2-bin python3-numpy python3-pil
tools/demo-video/make.sh
```
