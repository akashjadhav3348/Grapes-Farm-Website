import Swal from 'sweetalert2';
import 'sweetalert2/dist/sweetalert2.min.css';
import './dashboard-alerts.css';
import { notificationStyles, playNotificationSound } from './dashboardSound.js';

let alertCount = 0;
let previousInert = false;
function layerLifecycle() {
  let opened = false;
  return {
    didOpen() {
      const root = document.getElementById('root');
      if (alertCount === 0) previousInert = root?.inert ?? false;
      alertCount += 1;
      opened = true;
      if (root) root.inert = true;
      showLayer();
    },
    didDestroy() {
      if (!opened) return;
      opened = false;
      alertCount -= 1;
      const root = document.getElementById('root');
      if (root && alertCount === 0) root.inert = previousInert;
    },
  };
}

function showLayer() {
  const container = Swal.getContainer();
  container.classList.add('dashboard-swal-layer');
  if (typeof container.showPopover === 'function') {
    container.setAttribute('popover', 'manual');
    container.showPopover();
  }
}

const toast = Swal.mixin({
  toast: true,
  position: 'top-end',
  showConfirmButton: false,
  timer: 3000,
  timerProgressBar: true,
  customClass: { popup: 'dashboard-toast-popup' },
});

export function showDashboardToast(icon, title, { kind = icon === 'success' ? 'save' : icon === 'info' ? 'info' : 'warning', record = true, timer = 3000, sound = kind } = {}) {
  const { icon: symbol } = notificationStyles[kind];
  const text = icon === 'success'
    ? `Saved at ${new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
    : undefined;
  playNotificationSound(sound);
  if (record) window.dispatchEvent(new CustomEvent('dashboard-notification', { detail: { kind, title } }));
  return toast.fire({
    icon, timer, titleText: title, ...(text ? { text } : {}),
    iconHtml: `<i class="bi bi-${symbol}" aria-hidden="true"></i>`,
    customClass: { popup: `dashboard-toast-popup notice-${kind}` },
    ...layerLifecycle(),
  });
}

export async function confirmDashboardAction(message, { title = 'Confirm change', label = 'Confirm', color = '#087f42', detailsClass } = {}) {
  playNotificationSound('warning');
  const result = await Swal.fire({
    title, text: message, icon: 'warning',
    showCancelButton: true, confirmButtonText: label, cancelButtonText: 'Cancel',
    confirmButtonColor: color, focusCancel: true,
    customClass: { popup: 'dashboard-confirm-popup notice-warning', ...(detailsClass ? { htmlContainer: detailsClass } : {}) },
    ...layerLifecycle(),
  });
  return result.isConfirmed;
}
