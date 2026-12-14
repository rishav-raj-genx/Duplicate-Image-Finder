# Duplicate Image Finder

Browser-based perceptual hashing utility that detects exact duplicates, resized copies, and visually similar images in a batch using client-side Average Hash (`aHash`), Difference Hash (`dHash`), Hamming distance, and Union-Find grouping.

**Live Demo:** https://rishav-raj-genx.github.io/Duplicate-Image-Finder/

## Implemented Features

- **Perceptual Hashing (`aHash` + `dHash`):** Computes 64-bit `BigInt` average and gradient difference hashes over an 8×8 grayscale canvas projection (`computeHashes` in `app.js`).
- **Weighted Similarity & Connected Grouping:** Combines `aHash` (`70%`) and `dHash` (`30%`) Hamming similarity against a configurable threshold (`60%`–`100%`) and groups transitive matches via Union-Find.
- **Interactive Upload, Drag-and-Drop & Sample Batch:** Upload multiple image files, drag and drop onto the dropzone, or click **Load Sample Batch** to analyze a 4-image test dataset immediately.
- **Pairwise Inspection & Memory Hygiene:** Displays image dimensions/byte sizes, duplicate cluster cards, pair similarity percentages, and revokes Object URLs on clear.

## Technology Stack

- **Frontend:** Vanilla HTML5 Canvas (`ImageData`), CSS3 (responsive Grid/Flexbox glassmorphism), JavaScript (`BigInt`, FileReader/ObjectURL, Drag & Drop)
- **Hosting:** GitHub Pages

## Getting Started

Serve the folder locally:

```bash
git clone https://github.com/rishav-raj-genx/Duplicate-Image-Finder.git
cd Duplicate-Image-Finder
python3 -m http.server 8080
```

## Notes

- Runs 100% locally in the browser; images are never uploaded to a server.
- Browser decoding of HEIC/HEIF depends on native OS/browser codec support.
- Verified via `node --check app.js` and live browser checks; no automated test suite is included.

## License

Licensed under the [MIT License](LICENSE).
