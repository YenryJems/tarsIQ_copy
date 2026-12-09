let matchMediaMatcher = () => false;

export function setMatchMediaMatches(matcher) {
  if (typeof matcher === 'boolean') {
    matchMediaMatcher = () => matcher;
  } else if (typeof matcher === 'function') {
    matchMediaMatcher = matcher;
  } else {
    matchMediaMatcher = () => false;
  }
}

export function resetMatchMedia() {
  matchMediaMatcher = () => false;
}

if (typeof window !== 'undefined') {
  if (typeof window.ResizeObserver === 'undefined') {
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    window.ResizeObserver = MockResizeObserver;
    globalThis.ResizeObserver = MockResizeObserver;
  }

  if (typeof window.IntersectionObserver === 'undefined') {
    class MockIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
    window.IntersectionObserver = MockIntersectionObserver;
    globalThis.IntersectionObserver = MockIntersectionObserver;
  }

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query) => ({
      matches: Boolean(matchMediaMatcher(query)),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });

  if (!window.navigator.clipboard) {
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: {
        writeText: async () => {},
        readText: async () => '',
      },
    });
  }

  if (typeof window.URL !== 'undefined') {
    if (typeof window.URL.createObjectURL !== 'function') {
      window.URL.createObjectURL = () => 'blob:mock-object-url';
    }
    if (typeof window.URL.revokeObjectURL !== 'function') {
      window.URL.revokeObjectURL = () => {};
    }
  }

  if (typeof window.open === 'function' || typeof window.open === 'undefined') {
    window.open = () => null;
  }

  if (
    typeof window.HTMLElement !== 'undefined' &&
    typeof window.HTMLElement.prototype.scrollIntoView !== 'function'
  ) {
    window.HTMLElement.prototype.scrollIntoView = () => {};
  }

  const readBlobAsArrayBuffer = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new window.FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
      reader.readAsArrayBuffer(blob);
    });

  if (
    typeof window.Blob !== 'undefined' &&
    typeof window.Blob.prototype.arrayBuffer !== 'function'
  ) {
    window.Blob.prototype.arrayBuffer = function arrayBuffer() {
      return readBlobAsArrayBuffer(this);
    };
  }

  if (
    typeof window.File !== 'undefined' &&
    typeof window.File.prototype.arrayBuffer !== 'function'
  ) {
    window.File.prototype.arrayBuffer = function arrayBuffer() {
      return readBlobAsArrayBuffer(this);
    };
  }
}
