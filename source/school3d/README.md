# ৩D স্কুল (হোমপেজের গেট ও ক্যাম্পাস) যেভাবে তৈরি

ব্রাউজারের কোড: `src/lib/school3d/` · তৈরি ফাইল: `public/school3d/`

1. `model.py`, `build.py` — ছবি দেখে মাপ মিলিয়ে গেট, বারান্দা, পোর্টিকো, মাঠ, একাডেমিক ভবন (Blender Python, `pip install bpy`)
2. `trees.mjs` — গাছ ও ঝোপ (ez-tree) · `tex.py`, `board.js`, `mask.py` — টেক্সচার, নামফলক, মাঠের ঘাস/মাটি/রাস্তার মানচিত্র
3. `bake.py` → `compose.py` — সূর্য ও আকাশের আলো আগে থেকে হিসাব করা (Cycles)
4. `export.py` → `pack.mjs` → `ship.py` — GLB মডেল ও ওয়েব সাইজের ছবি

হাঁটার পথ ও জায়গার নাম বদলাতে শুধু `src/lib/school3d/path.js` সম্পাদনা করলেই চলে।
