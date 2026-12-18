const markdownMediaType: string = 'text/markdown;charset=utf-8';
const fallbackFileStem: string = 'manuscript';

export function manuscriptFileNameOf(projectName: string): string {
  const stem: string = projectName
    .trim()
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${stem.length === 0 ? fallbackFileStem : stem}.md`;
}

export function downloadText(fileName: string, text: string): void {
  const url: string = URL.createObjectURL(new Blob([text], { type: markdownMediaType }));
  const link: HTMLAnchorElement = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
