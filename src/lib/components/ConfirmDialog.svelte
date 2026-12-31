<script>
  let { title, text, button, onConfirm, onClose } = $props();

  const focus = (element) => element.focus();

  function confirmed() {
    onConfirm();
    onClose();
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onClose()} />

<div
  class="sidebar-dialog-backdrop"
  role="presentation"
  onclick={(e) => e.target === e.currentTarget && onClose()}
>
  <div class="sidebar-dialog confirm-dialog" role="alertdialog" aria-modal="true" aria-label={title}>
    <h2 class="sidebar-dialog-title">{title}</h2>
    <p>{text}</p>
    <div class="confirm-actions">
      <button type="button" class="theme-btn" use:focus onclick={onClose}>Cancel</button>
      <button type="button" class="theme-btn delete-btn" onclick={confirmed}>{button}</button>
    </div>
  </div>
</div>
