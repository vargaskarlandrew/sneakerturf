export default [
  {
    files: ['**/*.{js,cjs,mjs}'],
    languageOptions: {
      globals: Object.fromEntries(
        'clearInterval clearTimeout setTimeout setInterval clearInterval Response addEventListener innerWidth Element HTMLFormElement HTMLButtonElement FileReader HTMLImageElement HTMLInputElement alert confirm console document fetch URL URLSearchParams navigator window location localStorage sessionStorage performance crypto history FormData Blob File EventSource AbortSignal AbortController process globalThis Buffer require module'
          .split(' ')
          .map((k) => [k, 'readonly']),
      ),
    },
    rules: {
      'no-undef': 'error',
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-const-assign': 'error',
      'no-fallthrough': 'error',
      'no-duplicate-case': 'error',
      'no-async-promise-executor': 'error',
      'no-unused-vars': ['warn', { args: 'none' }],
    },
  },
]
