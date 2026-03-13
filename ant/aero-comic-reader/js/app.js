// app.js - Main Application Logic & Event Bindings

document.addEventListener('DOMContentLoaded', async () => {
    
    let currentFolderId = 'root';

    window.AeroUI.init();
    await renderLibrary();

    // Elements
    const uploadView = document.getElementById('upload-view');
    const readerView = document.getElementById('reader-view');
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const folderInput = document.getElementById('folder-input');
    const browseBtn = document.getElementById('browse-btn');
    const browseFolderBtn = document.getElementById('browse-folder-btn');
    const loadingOverlay = document.getElementById('loading-overlay');
    const loadingText = document.getElementById('loading-text');

    // Navigation Events
    document.getElementById('btn-back').addEventListener('click', async () => {
        readerView.classList.remove('active');
        uploadView.classList.add('active');
        window.ReaderLogic.cleanUp();
        await renderLibrary(); // Refresh library
    });

    // File Upload Handlers
    browseBtn.addEventListener('click', () => fileInput.click());
    if (browseFolderBtn) browseFolderBtn.addEventListener('click', () => folderInput.click());

    fileInput.addEventListener('change', async (e) => {
        if (e.target.files.length > 0) {
            await handleMultipleFiles(Array.from(e.target.files));
        }
        fileInput.value = ''; // reset
    });

    if (folderInput) {
        folderInput.addEventListener('change', async (e) => {
            if (e.target.files.length > 0) {
                await handleMultipleFiles(Array.from(e.target.files));
            }
            folderInput.value = '';
        });
    }

    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) { e.preventDefault(); e.stopPropagation(); }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'), false);
    });

    dropZone.addEventListener('drop', async (e) => {
        const dt = e.dataTransfer;
        
        if (dt.items) {
            const files = [];
            for (let i = 0; i < dt.items.length; i++) {
                const item = dt.items[i];
                if (item.kind === 'file') {
                    const entry = item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
                    if (entry) {
                        await traverseFileTree(entry, '', files);
                    } else {
                        const file = item.getAsFile();
                        if (file) files.push(file);
                    }
                }
            }
            if (files.length > 0) await handleMultipleFiles(files);
        } else {
            if (dt.files.length > 0) {
                await handleMultipleFiles(Array.from(dt.files));
            }
        }
    });

    async function traverseFileTree(item, path, filesObj) {
        path = path || "";
        if (item.isFile) {
            const file = await new Promise(resolve => item.file(resolve));
            filesObj.push(file);
        } else if (item.isDirectory) {
            const dirReader = item.createReader();
            const entries = await new Promise(resolve => dirReader.readEntries(resolve));
            for (let i = 0; i < entries.length; i++) {
                await traverseFileTree(entries[i], path + item.name + "/", filesObj);
            }
        }
    }

    // Library Click Event
    document.getElementById('library-grid').addEventListener('click', async (e) => {
        const folderItem = e.target.closest('.folder-item');
        if (folderItem) {
            currentFolderId = folderItem.dataset.id;
            document.getElementById('current-folder-name').textContent = `> ${folderItem.dataset.name}`;
            document.getElementById('btn-back-folder').classList.remove('hidden');
            await renderLibrary();
            return;
        }

        const item = e.target.closest('.comic-item');
        if (item) {
            const id = item.dataset.id;
            const title = item.dataset.title;
            await openFromLibrary(id, title);
        }
    });

    document.getElementById('btn-new-folder').addEventListener('click', async () => {
        const name = prompt('Enter folder name:');
        if (name && name.trim() !== '') {
            const id = 'folder_' + Date.now();
            await window.AeroDB.createFolder(id, name.trim());
            await renderLibrary();
        }
    });

    document.getElementById('btn-back-folder').addEventListener('click', async () => {
        currentFolderId = 'root';
        document.getElementById('current-folder-name').textContent = '';
        document.getElementById('btn-back-folder').classList.add('hidden');
        await renderLibrary();
    });

    // Main Open Functions
    async function handleMultipleFiles(files) {
        const supportedExtensions = ['cbz', 'cbr', 'zip', 'rar', 'pdf'];
        const validFiles = files.filter(f => {
            if (!f.name) return false;
            const ext = f.name.split('.').pop().toLowerCase();
            return supportedExtensions.includes(ext);
        });

        if (validFiles.length === 0) {
            alert('No supported comic files found (.cbz, .cbr, .pdf).');
            return;
        }

        let firstBlobs = null;
        let firstName = null;

        for (let i = 0; i < validFiles.length; i++) {
            const file = validFiles[i];
            try {
                showLoading(`Processing ${i + 1} / ${validFiles.length}: ${file.name}...`);
                const blobs = await window.AeroParser.extractComicContent(file);
                
                showLoading(`Saving ${i + 1} / ${validFiles.length}: ${file.name} to Library...`);
                const comicId = 'local_' + Date.now() + '_' + i;
                await window.AeroDB.saveComic(comicId, file.name, blobs, currentFolderId);
                
                if (i === 0) {
                    firstBlobs = blobs;
                    firstName = file.name;
                }
            } catch (err) {
                console.error(`Failed to load ${file.name}:`, err);
            }
        }
        
        hideLoading();
        
        if (validFiles.length === 1 && firstBlobs) {
            await openReader(firstBlobs, firstName);
        } else {
            await renderLibrary(); // Refresh view to show imported collection
        }
    }

    async function openFromLibrary(comicId, title) {
        try {
            showLoading(`Opening ${title}...`);
            const pageRecords = await window.AeroDB.getComicPages(comicId);
            const blobs = pageRecords.map(r => r.blob);
            await openReader(blobs, title);
        } catch (err) {
            alert('Error reading from Library: ' + err);
        } finally {
            hideLoading();
        }
    }

    async function openReader(blobs, title) {
        document.getElementById('comic-title').textContent = title;
        window.ReaderLogic.loadPages(blobs);
        window.AeroUI.updateIndicators();

        uploadView.classList.remove('active');
        readerView.classList.add('active');
        
        // Focus reader area so keyboard works without clicking first
        document.getElementById('reader-area').focus();
    }

    async function renderLibrary() {
        const grid = document.getElementById('library-grid');
        grid.innerHTML = '';
        
        if (currentFolderId === 'root') {
            const folders = await window.AeroDB.getFolders();
            for (const folder of folders) {
                const div = document.createElement('div');
                div.className = 'folder-item';
                div.dataset.id = folder.id;
                div.dataset.name = folder.name;
                div.innerHTML = `<i class="material-icons-round">folder</i><div class="folder-name">${folder.name}</div>`;
                grid.appendChild(div);
            }
        }

        const comics = await window.AeroDB.getComicsList(currentFolderId);
        if (comics.length === 0 && grid.children.length === 0) {
            grid.innerHTML = '<p style="color:var(--text-secondary);grid-column:1/-1;">No files in this folder.</p>';
            return;
        }

        for (const comic of comics) {
            const coverBlob = await window.AeroDB.getComicCover(comic.id);
            const div = document.createElement('div');
            div.className = 'comic-item';
            div.dataset.id = comic.id;
            div.dataset.title = comic.title;

            const img = document.createElement('img');
            img.className = 'comic-cover';
            if (coverBlob) {
                img.src = URL.createObjectURL(coverBlob);
            } else {
                img.alt = 'No Cover';
            }

            const title = document.createElement('div');
            title.className = 'comic-title';
            title.textContent = comic.title;

            div.appendChild(img);
            div.appendChild(title);
            grid.appendChild(div);
            
            // Note: In a true prod app, we should revokeObjectURL when library grid unmounts.
        }
    }

    // Loaders
    function showLoading(text) {
        loadingText.textContent = text;
        loadingOverlay.classList.remove('hidden');
    }

    function hideLoading() {
        loadingOverlay.classList.add('hidden');
    }
});
