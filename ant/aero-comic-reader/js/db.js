// db.js - Dexie.js setup

const db = new Dexie('AeroComicLibrary');

db.version(1).stores({
  comics: 'id, title, timestamp',
  pages: '++id, comicId, pageNum, blob'
});

db.version(2).stores({
  comics: 'id, title, folderId, timestamp',
  folders: 'id, name, timestamp'
}).upgrade(tx => {
  return tx.comics.toCollection().modify(comic => {
    comic.folderId = 'root';
  });
});

window.AeroDB = {
  async saveComic(id, title, fileDataArray, folderId = 'root') {
    await db.transaction('rw', db.comics, db.pages, async () => {
      // Create comic entry
      await db.comics.put({
        id: id,
        title: title,
        folderId: folderId,
        timestamp: Date.now()
      });
      
      // Clear old pages if any (overwrite)
      await db.pages.where('comicId').equals(id).delete();

      // Bulk add pages
      const pages = fileDataArray.map((blob, index) => ({
        comicId: id,
        pageNum: index + 1,
        blob: blob
      }));
      await db.pages.bulkAdd(pages);
    });
  },

  async getFolders() {
    return await db.folders.orderBy('timestamp').toArray();
  },

  async createFolder(id, name) {
    await db.folders.put({ id, name, timestamp: Date.now() });
  },

  async getComicsList(folderId = 'root') {
    return await db.comics.where('folderId').equals(folderId).reverse().sortBy('timestamp');
  },

  async getComicPages(comicId) {
    return await db.pages.where('comicId').equals(comicId).sortBy('pageNum');
  },

  async getComicCover(comicId) {
    const firstPage = await db.pages.where('comicId').equals(comicId).and(p => p.pageNum === 1).first();
    return firstPage ? firstPage.blob : null;
  },

  async deleteComic(comicId) {
    await db.transaction('rw', db.comics, db.pages, async () => {
      await db.comics.delete(comicId);
      await db.pages.where('comicId').equals(comicId).delete();
    });
  }
};
