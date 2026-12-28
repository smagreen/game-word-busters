// The word list as a compact tree of letters, so the solver can give up on a
// path as soon as no word starts that way (spec §3.3, §6).

export const NOT_WORD = 0, ACCEPTED = 1, EVERYDAY = 2;

export class Dictionary {
  // Node 0 is the root. A node's children are a linked list: child -> sibling -> sibling.
  private letter: Uint8Array;
  private child: Int32Array;
  private sibling: Int32Array;
  private kind: Uint8Array;

  /** `text` is sorted, one word per line, with "+" after everyday words. */
  constructor(text: string) {
    const max = text.length + 1;
    const letter = new Uint8Array(max), child = new Int32Array(max), sibling = new Int32Array(max), kind = new Uint8Array(max);
    let count = 1;
    const path = [0]; // nodes of the previous word
    let prev = '';
    for (const line of text.split('\n')) {
      if (!line) continue;
      const every = line.endsWith('+');
      const word = every ? line.slice(0, -1) : line;
      let k = 0;
      while (k < prev.length && k < word.length && prev[k] === word[k]) k++;
      // Sorted input: a new letter always goes straight after the previous word's node at that depth.
      let after = k < prev.length ? path[k + 1]! : 0;
      path.length = k + 1;
      for (let i = k; i < word.length; i++) {
        const n = count++;
        letter[n] = word.charCodeAt(i);
        if (after) sibling[after] = n; else child[path[i]!] = n;
        after = 0;
        path.push(n);
      }
      kind[path[word.length]!] = every ? EVERYDAY : ACCEPTED;
      prev = word;
    }
    this.letter = letter.slice(0, count);
    this.child = child.slice(0, count);
    this.sibling = sibling.slice(0, count);
    this.kind = kind.slice(0, count);
  }

  /** Follow `letters` down from a node. -1 when no word goes that way. */
  walk(node: number, letters: string): number {
    for (let i = 0; i < letters.length; i++) {
      const code = letters.charCodeAt(i);
      let n = this.child[node]!;
      while (n && this.letter[n] !== code) n = this.sibling[n]!;
      if (!n) return -1;
      node = n;
    }
    return node;
  }

  /** NOT_WORD, ACCEPTED or EVERYDAY for the word ending at a node. */
  kindAt(node: number): number {
    return node > 0 ? this.kind[node]! : NOT_WORD;
  }

  has(word: string): boolean {
    return this.kindAt(this.walk(0, word)) !== NOT_WORD;
  }
}
