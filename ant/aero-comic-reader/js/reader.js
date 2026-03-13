// reader.js - Core Reader Logic

class AeroReader {
  constructor() {
    this.pages = []; // URLs of blobs
    this.blobs = [];
    this.currentPage = 1;
    this.layout = 'single'; // single, double, strip
    this.fitMode = 'height'; // width or height
    
    this.readerArea = document.getElementById('reader-area');
    this.observer = null;
  }

  loadPages(blobs) {
    this.blobs = blobs;
    // create object urls
    this.pages.forEach(url => URL.revokeObjectURL(url));
    this.pages = blobs.map(b => URL.createObjectURL(b));
    this.currentPage = 1;

    this.render();
  }

  render() {
    this.readerArea.innerHTML = ''; // clear
    this.readerArea.scrollTop = 0;

    // Apply fit mode
    this.readerArea.className = `reader-area ${this.layout}-layout fit-${this.fitMode}`;

    // Create page DOM elements
    this.pages.forEach((url, i) => {
      const img = document.createElement('img');
      // For Lazy Loading in long strip mode, we use dataset.src. Otherwise set src.
      img.dataset.src = url;
      img.className = 'comic-page';
      img.dataset.index = i + 1; // 1-indexed
      
      this.readerArea.appendChild(img);
    });

    this.updateVisibility();
    this.setupLazyLoading();
  }

  setupLazyLoading() {
    if (this.observer) this.observer.disconnect();

    this.observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          if (img.dataset.src && !img.src) {
            img.src = img.dataset.src;
          }
          // In strip mode, update current page indicator based on majority visible
          if (this.layout === 'strip' && entry.intersectionRatio > 0.5) {
            this.currentPage = parseInt(img.dataset.index);
            window.AeroUI.updateIndicators();
          }
        }
      });
    }, {
      root: this.readerArea,
      threshold: 0.5 // trigger when 50% visible for strip tracking
    });

    // Also need a more eager observer just to load images
    const loadObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          if (img.dataset.src && !img.src) {
            img.src = img.dataset.src;
          }
        }
      });
    }, { rootMargin: '500px 0px' });

    Array.from(this.readerArea.children).forEach(img => {
      this.observer.observe(img);
      loadObserver.observe(img);
    });
  }

  updateVisibility() {
    if (this.layout === 'strip') {
      // In strip, all lazy-load. Just ensure the first few have src initialized immediately for quick rendering
      Array.from(this.readerArea.children).forEach(img => {
        img.classList.remove('current', 'next');
      });
      return;
    }

    const imgs = Array.from(this.readerArea.children);
    imgs.forEach(img => img.classList.remove('current', 'next'));

    const currentIndex = this.currentPage - 1;
    const currentImg = imgs[currentIndex];

    if (currentImg) {
      currentImg.classList.add('current');
      if (!currentImg.src) currentImg.src = currentImg.dataset.src;
    }

    if (this.layout === 'double') {
      const isFirstOrLast = (this.currentPage === 1 || this.currentPage === this.pages.length);
      // Commonly, cover is single. Page 2-3 are double.
      // We will do a simple contiguous double: if current is Even, show it + next
      if (this.currentPage < this.pages.length && !isFirstOrLast) {
         const nextImg = imgs[currentIndex + 1];
         if (nextImg) {
           nextImg.classList.add('next');
           if (!nextImg.src) nextImg.src = nextImg.dataset.src;
         }
      }
    }
  }

  next() {
    if (this.layout === 'strip') return; // Handled by scroll
    let step = 1;
    if (this.layout === 'double' && this.currentPage > 1 && this.currentPage < this.pages.length - 1) {
      step = 2;
    }
    if (this.currentPage + step <= this.pages.length) {
      this.currentPage += step;
      this.updateVisibility();
      this.readerArea.scrollTop = 0;
      window.AeroUI.updateIndicators();
    }
  }

  prev() {
    if (this.layout === 'strip') return;
    let step = 1;
    if (this.layout === 'double' && this.currentPage > 2) {
      step = 2;
    }
    if (this.currentPage - step >= 1) {
      this.currentPage -= step;
      this.updateVisibility();
      this.readerArea.scrollTop = 0;
      window.AeroUI.updateIndicators();
    }
  }

  goTo(pageNum) {
    if (pageNum < 1 || pageNum > this.pages.length) return;
    this.currentPage = pageNum;
    
    if (this.layout === 'strip') {
      const img = this.readerArea.children[pageNum - 1];
      if (img) img.scrollIntoView({ behavior: 'smooth' });
    } else {
      this.updateVisibility();
    }
    window.AeroUI.updateIndicators();
  }

  setLayout(layout) {
    this.layout = layout;
    this.render();
    if (layout === 'strip') {
      this.goTo(this.currentPage);
    }
  }

  setFit(fit) {
    this.fitMode = fit;
    this.readerArea.className = `reader-area ${this.layout}-layout fit-${this.fitMode}`;
  }

  cleanUp() {
    this.pages.forEach(url => URL.revokeObjectURL(url));
    this.pages = [];
    this.blobs = [];
    this.readerArea.innerHTML = '';
  }
}

window.ReaderLogic = new AeroReader();
