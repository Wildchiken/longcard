/** Characters of a text without its marks, pictures and spaces. */
export const charCount = (md: string) =>
  md
    .replace(/^\+{3,}$/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/[\s#>*=`\-[\]()!\\]/g, '').length
