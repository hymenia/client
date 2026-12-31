<script>
  let { title, text, button, onConfirm, onClose } = $props();

  function show(dialog) {
    dialog.showModal();
    return { destroy: () => dialog.close() };
  }

  function confirmed() {
    onConfirm();
    onClose();
  }
</script>

<dialog
  class="confirm-modal"
  role="alertdialog"
  aria-label={title}
  use:show
  oncancel={(e) => {
    e.preventDefault();
    onClose();
  }}
>
  <div
    class="sidebar-dialog-backdrop"
    role="presentation"
    onclick={(e) => e.target === e.currentTarget && onClose()}
  >
    <div class="sidebar-dialog confirm-dialog">
      <h2 class="sidebar-dialog-title">{title}</h2>
      <p>{text}</p>
      <div class="confirm-actions">
        <button type="button" class="theme-btn" onclick={onClose}>Cancel</button>
        <button type="button" class="theme-btn delete-btn" onclick={confirmed}>{button}</button>
      </div>
    </div>
  </div>
</dialog>
