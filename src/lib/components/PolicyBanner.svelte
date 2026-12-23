<script module>
  // change this when the privacy policy or terms change
  const POLICY_DATE = '2026-12-23';

  export const markPolicySeen = () => localStorage.setItem('hymenia_policy_seen', POLICY_DATE);
</script>

<script>
  let { onOpenSettings } = $props();

  let show = $state(localStorage.getItem('hymenia_policy_seen') !== POLICY_DATE);

  function dismiss() {
    markPolicySeen();
    show = false;
  }
</script>

{#if show}
  <div class="policy-banner" role="status">
    <p>
      <strong>We've updated our <a href="/privacy" target="_blank">Privacy Policy</a> and <a href="/terms" target="_blank">Terms</a>.</strong>
      The changes are in effect now. Please read both articles again.
      If you don't agree, you can <button type="button" class="inline-notice-link" onclick={() => onOpenSettings?.()}>delete your account</button> in settings.
    </p>
    <button type="button" class="theme-btn" onclick={dismiss}>Got it</button>
  </div>
{/if}
