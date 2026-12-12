import { isScriptFile } from './orphanImports.mjs';

export class UsageCollector {
  constructor(repository) {
    this.repository = repository;
  }

  collect(rootFiles) {
    const state = {
      reached: new Set(),
      usedNames: new Set(),
      wholeFiles: new Set(),
      unresolved: [],
      queue: [],
    };
    for (const file of rootFiles) this.reach(state, file);
    while (state.queue.length > 0) {
      const file = state.queue.shift();
      if (isScriptFile(file)) this.followReferences(state, file);
    }
    return { reached: state.reached, usedNames: state.usedNames, unresolved: state.unresolved };
  }

  reach(state, file) {
    if (state.reached.has(file)) return;
    state.reached.add(file);
    state.queue.push(file);
  }

  followReferences(state, file) {
    for (const reference of this.repository.referencesOf(file)) {
      if (reference.isReexport) continue;
      const target = this.repository.resolve(file, reference.specifier);
      if (target === undefined) {
        if (this.repository.isLocalSpecifier(file, reference.specifier))
          state.unresolved.push(`${file}: ${reference.specifier}`);
        continue;
      }
      this.reach(state, target);
      if (!isScriptFile(target)) continue;
      for (const name of reference.names) this.useName(state, target, name);
      if (reference.isWhole) this.useWholeModule(state, target);
    }
  }

  useName(state, file, name) {
    const defining = this.repository.definingFile(file, name);
    if (defining === undefined) return;
    state.usedNames.add(`${defining.file}#${defining.name}`);
    this.reach(state, defining.file);
  }

  useWholeModule(state, file) {
    if (state.wholeFiles.has(file)) return;
    state.wholeFiles.add(file);
    const { local, reexports, stars } = this.repository.exportsOf(file);
    for (const name of local.keys()) state.usedNames.add(`${file}#${name}`);
    for (const name of reexports.keys()) this.useName(state, file, name);
    for (const specifier of stars) {
      const target = this.repository.resolve(file, specifier);
      if (target === undefined) continue;
      this.reach(state, target);
      this.useWholeModule(state, target);
    }
  }
}
