// Every page keeps its own stylesheet (src/pages/<Name>.css). Because a single-page app keeps all
// loaded CSS alive, this plugin scopes each page's rules under ".pg-<name>" (the page wrapper) and
// gives its @keyframes a page prefix, so two pages can use the same class names without clashing.
const scopePageCss = () => ({
  postcssPlugin: 'scope-page-css',
  Once(root, { result }) {
    const file = (result.opts.from || '').replace(/\\/g, '/');
    const m = /\/src\/pages\/([\w-]+)\.css$/.exec(file);
    if (!m) return;
    const name = m[1].toLowerCase(), prefix = `.pg-${name}`;
    const kf = new Map();
    root.walkAtRules(/keyframes$/, at => { kf.set(at.params, `${name}-${at.params}`); at.params = `${name}-${at.params}`; });
    root.walkDecls(/^(-webkit-)?animation(-name)?$/, d => {
      d.value = d.value.replace(/[\w-]+/g, t => kf.get(t) || t);
    });
    root.walkRules(rule => {
      if (rule.parent && rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
      rule.selectors = rule.selectors.map(sel => {
        sel = sel.trim();
        if (sel.startsWith(prefix)) return sel;
        if (/^(html|:root)\b/.test(sel)) return sel.replace(/^(html|:root)/, `html:has(body[data-page="${name}"])`);
        if (/^body\b/.test(sel)) return sel.replace(/^body/, `body[data-page="${name}"]`);
        return `${prefix} ${sel}`;
      });
    });
  }
});
scopePageCss.postcss = true;

export default { plugins: [scopePageCss()] };
