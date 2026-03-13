// ui.js - Event listeners, sliders, menus, and Loupe plugin

window.AeroUI = {
  init() {
    this.bindButtons();
    this.bindKeyboard();
    this.bindSlider();
    this.bindScroll();
    this.initLoupe();
  },

  updateIndicators() {
    const total = window.ReaderLogic.pages.length;
    const current = window.ReaderLogic.currentPage;
    
    document.getElementById('page-indicator').textContent = `${current} / ${total}`;
    
    const slider = document.getElementById('page-slider');
    slider.max = total;
    slider.value = current;
    
    // update thumbnail
    if (window.ReaderLogic.pages[current - 1]) {
      const previewImg = document.querySelector('#thumbnail-preview img');
      previewImg.src = window.ReaderLogic.pages[current - 1];
    }
  },

  bindButtons() {
    // Layouts
    const layouts = ['single', 'double', 'strip'];
    layouts.forEach(l => {
      document.getElementById(`layout-${l}`).addEventListener('click', (e) => {
        document.querySelectorAll('.layout-toggles .icon-btn').forEach(btn => btn.classList.remove('active'));
        e.currentTarget.classList.add('active');
        window.ReaderLogic.setLayout(l);
      });
    });

    // Fits
    const fits = ['width', 'height'];
    fits.forEach(f => {
      document.getElementById(`btn-fit-${f}`).addEventListener('click', (e) => {
        document.getElementById('btn-fit-width').classList.remove('active');
        document.getElementById('btn-fit-height').classList.remove('active');
        e.currentTarget.classList.add('active');
        window.ReaderLogic.setFit(f);
      });
    });

    // Fullscreen
    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
          console.error(`Error attempting to enable fullscreen mode: ${err.message}`);
        });
      } else {
        document.exitFullscreen();
      }
    });

    // Navigation
    document.getElementById('btn-next').addEventListener('click', () => window.ReaderLogic.next());
    document.getElementById('btn-prev').addEventListener('click', () => window.ReaderLogic.prev());

    // Hide/Show toolbars slightly on moving mouse
    const readerView = document.getElementById('reader-view');
    let timeout;
    readerView.addEventListener('mousemove', () => {
      readerView.classList.add('ui-visible');
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        readerView.classList.remove('ui-visible');
      }, 3000); // hide after 3 seconds of inactivity
    });
  },

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (document.getElementById('reader-view').classList.contains('active')) {
        if (e.key === 'ArrowRight') {
          window.ReaderLogic.next();
        } else if (e.key === 'ArrowLeft') {
          window.ReaderLogic.prev();
        } else if (e.key === 'f') {
          document.getElementById('btn-fullscreen').click();
        } else if (e.key === 'Escape') {
          document.getElementById('btn-back').click();
        }
      }
    });
  },

  bindScroll() {
    const readerArea = document.getElementById('reader-area');
    let scrollTimeout = null;

    readerArea.addEventListener('wheel', (e) => {
      if (document.getElementById('reader-view').classList.contains('active')) {
        if (window.ReaderLogic.layout === 'strip') return; // let native scrolling handle Strip mode
        
        const atTop = readerArea.scrollTop === 0;
        const atBottom = Math.abs(readerArea.scrollHeight - readerArea.scrollTop - readerArea.clientHeight) <= 5;

        if (e.deltaY > 0 && atBottom) {
          e.preventDefault();
          if (!scrollTimeout) {
            window.ReaderLogic.next();
            scrollTimeout = setTimeout(() => scrollTimeout = null, 400);
          }
        } else if (e.deltaY < 0 && atTop) {
          e.preventDefault();
          if (!scrollTimeout) {
            window.ReaderLogic.prev();
            scrollTimeout = setTimeout(() => scrollTimeout = null, 400);
          }
        }
      }
    }, { passive: false });
  },

  bindSlider() {
    const slider = document.getElementById('page-slider');
    const tooltip = document.getElementById('slider-tooltip');
    const preview = document.getElementById('thumbnail-preview');
    const previewImg = preview.querySelector('img');

    slider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      tooltip.textContent = `Page ${val}`;
      
      // Update preview
      if (window.ReaderLogic.pages[val - 1]) {
        previewImg.src = window.ReaderLogic.pages[val - 1];
      }

      // Calculate position
      const percent = (val - slider.min) / (slider.max - slider.min);
      const trackWidth = slider.offsetWidth;
      const thumbOffset = percent * trackWidth;
      
      // We limit to bounds
      tooltip.style.left = `${thumbOffset}px`;
      preview.style.left = `${thumbOffset}px`;
    });

    slider.addEventListener('change', (e) => {
      const val = parseInt(e.target.value);
      window.ReaderLogic.goTo(val);
    });
  },

  initLoupe() {
    const loupe = document.getElementById('loupe');
    const readerArea = document.getElementById('reader-area');
    const LOUPE_SIZE = 200; // Half size for centering
    const ZOOM_LEVEL = 2.5; // Scale

    readerArea.addEventListener('mousemove', (e) => {
      // Loupe requires "Shift" key held to activate to prevent annoying user (optional, we use Ctrl or Shift)
      if (!e.shiftKey) {
        loupe.classList.add('hidden');
        return;
      }

      const target = e.target;
      if (target.tagName.toLowerCase() === 'img' && target.classList.contains('comic-page')) {
        loupe.classList.remove('hidden');

        const rect = target.getBoundingClientRect();
        
        // Mouse relative to img
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        // Move loupe to cursor
        loupe.style.left = `${e.clientX - LOUPE_SIZE/2}px`;
        loupe.style.top = `${e.clientY - LOUPE_SIZE/2}px`;

        // Update loupe internal background
        loupe.style.backgroundImage = `url("${target.src || target.dataset.src}")`;
        loupe.style.backgroundRepeat = 'no-repeat';
        
        // Background size is scaled image
        const bgX = rect.width * ZOOM_LEVEL;
        const bgY = rect.height * ZOOM_LEVEL;
        loupe.style.backgroundSize = `${bgX}px ${bgY}px`;

        // Background position to center mouse
        const posX = (x * ZOOM_LEVEL) - (LOUPE_SIZE / 2);
        const posY = (y * ZOOM_LEVEL) - (LOUPE_SIZE / 2);
        
        loupe.style.backgroundPosition = `-${posX}px -${posY}px`;
      } else {
        loupe.classList.add('hidden');
      }
    });

    readerArea.addEventListener('mouseleave', () => {
       loupe.classList.add('hidden');
    });
    
    // Hide when shift released
    window.addEventListener('keyup', (e) => {
      if(e.key === 'Shift') loupe.classList.add('hidden');
    });
  }
};
