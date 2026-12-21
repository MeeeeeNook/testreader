// Display-only clean-up: imported passages often carry empty <p> spacers that open large gaps,
// especially on phones. Stored test content is never changed.
export function collapseBlankParagraphs(html: string): string {
  if (!html || typeof document === 'undefined') return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  template.content.querySelectorAll('p,div').forEach(node => {
    const element = node as HTMLElement;
    if (element.querySelector('[data-slot],img,svg,table,audio,video,input,select,textarea,iframe')) return;
    const children = Array.from(element.children);
    if (children.some(child => child.tagName !== 'BR')) return;
    if ((element.textContent || '').replace(/[\s\u00a0\u200b]+/g, '') !== '') return;
    element.remove();
  });
  const container = document.createElement('div');
  container.append(template.content);
  return container.innerHTML;
}
