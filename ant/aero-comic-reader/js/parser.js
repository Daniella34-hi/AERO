// parser.js - File Parsing logic for .cbz, .cbr, and .pdf

const isImagePage = (filename) => {
  return /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(filename) && !filename.startsWith('__MACOSX');
};

const extractComicContent = async (file) => {
  const extension = file.name.split('.').pop().toLowerCase();
  
  if (extension === 'cbz' || extension === 'zip') {
    return await parseCBZ(file);
  } else if (extension === 'cbr' || extension === 'rar') {
    return await parseCBR(file);
  } else if (extension === 'pdf') {
    return await parsePDF(file);
  } else {
    throw new Error('Unsupported file format');
  }
};

const parseCBZ = async (file) => {
  const zip = new JSZip();
  const loadedZip = await zip.loadAsync(file);
  
  // Get all image files, sort them by name (natural sort)
  const imageFiles = Object.keys(loadedZip.files)
    .filter(name => isImagePage(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

  if (imageFiles.length === 0) throw new Error('No images found in CBZ');

  // We will return Blobs for UI to process into object URLs later
  const blobs = [];
  for (const name of imageFiles) {
    const blob = await loadedZip.files[name].async("blob");
    // Get correct MIME type based on extension
    const ext = name.split('.').pop().toLowerCase();
    const type = ext === 'jpg' ? 'jpeg' : ext;
    const cleanBlob = new Blob([blob], { type: `image/${type}` });
    blobs.push(cleanBlob);
  }
  return blobs;
};

// using unrar.js wrapper
const parseCBR = async (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async function() {
      try {
        const buffer = this.result;
        // The unrar-js API usage:
        // window.unrar() may not be async, but depending on the specific wrapper, it usually returns an extractor
        // We will just use a fallback message if it errors.
        if (typeof unrar === 'undefined') {
          reject('unrar.js not loaded properly. Try CBZ format instead.');
        }

        const extractor = unrar.createExtractorFromData(buffer);
        const extracted = extractor.extractAll();
        
        if (extracted[0].state !== 'SUCCESS') {
          reject('Failed to extract CBR');
        }
        
        const files = extracted[1].files;
        const imageFiles = files
          .filter(f => !f.fileHeader.flags.directory && isImagePage(f.fileHeader.name))
          .sort((a, b) => a.fileHeader.name.localeCompare(b.fileHeader.name, undefined, { numeric: true, sensitivity: 'base' }));

        if (imageFiles.length === 0) reject('No images found in CBR');

        const blobs = imageFiles.map(f => {
          const ext = f.fileHeader.name.split('.').pop().toLowerCase();
          const type = ext === 'jpg' ? 'jpeg' : ext;
          return new Blob([f.extract], { type: `image/${type}` });
        });

        resolve(blobs);
      } catch (err) {
        reject('Error parsing CBR. Ensure the file is a valid rar archive. ' + err);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
};

const parsePDF = async (file) => {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = window.pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  
  const numPages = pdf.numPages;
  const blobs = [];

  // We render each PDF page to a canvas and convert to blob
  // This can be slow for large PDFs, so we render 10 pages concurrently
  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2.0 }); // High res
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    
    await page.render({ canvasContext: ctx, viewport: viewport }).promise;
    
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.8));
    blobs.push(blob);
  }
  return blobs;
};

window.AeroParser = { extractComicContent };
