// Languages shown in the language dropdown.
// id = internal value (also the name the code highlighter uses), label = what the user sees,
// ext = file extensions, used to detect the language of an uploaded file.
export const LANGUAGES = [
  { id: 'python', label: 'Python', ext: ['py'] },
  { id: 'javascript', label: 'JavaScript', ext: ['js', 'jsx', 'mjs', 'cjs'] },
  { id: 'typescript', label: 'TypeScript', ext: ['ts', 'tsx'] },
  { id: 'java', label: 'Java', ext: ['java'] },
  { id: 'c', label: 'C', ext: ['c', 'h'] },
  { id: 'cpp', label: 'C++', ext: ['cpp', 'cc', 'cxx', 'hpp'] },
  { id: 'csharp', label: 'C#', ext: ['cs'] },
  { id: 'go', label: 'Go', ext: ['go'] },
  { id: 'rust', label: 'Rust', ext: ['rs'] },
  { id: 'php', label: 'PHP', ext: ['php'] },
  { id: 'ruby', label: 'Ruby', ext: ['rb'] },
  { id: 'kotlin', label: 'Kotlin', ext: ['kt', 'kts'] },
  { id: 'swift', label: 'Swift', ext: ['swift'] },
  { id: 'sql', label: 'SQL', ext: ['sql'] },
  { id: 'html', label: 'HTML', ext: ['html', 'htm'] },
  { id: 'css', label: 'CSS', ext: ['css'] },
];

export const languageLabel = (id) => LANGUAGES.find((l) => l.id === id)?.label || id;

// "sorting.PY" -> "python". Returns null if the extension is unknown.
export function detectLanguage(fileName) {
  const ext = fileName.split('.').pop()?.toLowerCase();
  return LANGUAGES.find((l) => l.ext.includes(ext))?.id ?? null;
}

export const ACCEPTED_EXTENSIONS = LANGUAGES.flatMap((l) => l.ext.map((e) => `.${e}`)).join(',');

export const SAMPLE_CODE = `def binary_search(arr, target):
    left, right = 0, len(arr)
    while left <= right:
        mid = (left + right) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`;
