let touchStartX = null;
let touchStartY = null;

document.querySelector('.app-shell').addEventListener('touchstart', (e) => {
  touchStartX = e.changedTouches[0].screenX;
  touchStartY = e.changedTouches[0].screenY;
}, { passive: true });

document.querySelector('.app-shell').addEventListener('touchend', (e) => {
  if (touchStartX === null || touchStartY === null) return;
  const touchEndX = e.changedTouches[0].screenX;
  const touchEndY = e.changedTouches[0].screenY;
  
  const diffX = touchEndX - touchStartX;
  const diffY = touchEndY - touchStartY;
  
  if (e.target.closest('.nav') || e.target.closest('.adv-tabs-header') || e.target.closest('table')) {
    touchStartX = null;
    touchStartY = null;
    return;
  }
  
  if (Math.abs(diffX) > 70 && Math.abs(diffX) > Math.abs(diffY)) {
    const navButtons = Array.from(document.querySelectorAll('.sidebar [data-view]'));
    const currentViewId = document.querySelector('.view.active')?.id;
    let currentIndex = navButtons.findIndex(btn => btn.dataset.view === currentViewId);
    
    if (currentIndex !== -1) {
      if (diffX > 0) { 
        if (currentIndex > 0) typeof switchView === "function" && switchView(navButtons[currentIndex - 1].dataset.view);
      } else { 
        if (currentIndex < navButtons.length - 1) typeof switchView === "function" && switchView(navButtons[currentIndex + 1].dataset.view);
      }
    }
  }
  
  touchStartX = null;
  touchStartY = null;
}, { passive: true });
