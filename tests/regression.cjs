const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function makeDocument(){
  const classes=new Set(), properties=new Map();
  return {defaultView:{closed:false},querySelectorAll:()=>[],body:{
    classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name),contains:name=>classes.has(name),remove:(...names)=>names.forEach(n=>classes.delete(n))},
    style:{setProperty:(k,v)=>properties.set(k,v),removeProperty:k=>properties.delete(k),getPropertyValue:k=>properties.get(k)}
  }};
}
function setup(){
  const main=makeDocument(),popout=makeDocument();
  const sandbox={module:{exports:{}},document:main,activeDocument:popout,window:{requestAnimationFrame:()=>1,cancelAnimationFrame(){}},
    require:id=>id==='obsidian'?{Plugin:class {},PluginSettingTab:class {},Platform:{isMobile:false}}:id==='@codemirror/view'?{ViewPlugin:{fromClass:()=>({})},WidgetType:class {},Decoration:{widget:()=>({})}}:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../main.js'),'utf8'),sandbox);
  const plugin=new sandbox.module.exports.default();
  plugin.app={workspace:{iterateAllLeaves:cb=>cb({view:{containerEl:{ownerDocument:popout}}})}};
  plugin.saveData=async()=>{};
  return {plugin,main,popout,sandbox};
}
test('settings apply immediately to main and popout documents and survive focus changes',async()=>{
  const {plugin,main,popout,sandbox}=setup();
  let finish;plugin.saveData=()=>new Promise(resolve=>{finish=resolve;});
  const saving=plugin.updateSettings({showGuides:false,showFoldArrows:false,colorGuidesByHeading:false,guideLineWidth:1.7,compactLists:false});
  for(const doc of [main,popout]){
    assert.equal(doc.body.classList.contains('sts-indentation-enabled'),true);
    assert.equal(doc.body.classList.contains('sts-indentation-guides-enabled'),false);
    assert.equal(doc.body.classList.contains('sts-indentation-fold-arrows-enabled'),false);
    assert.equal(doc.body.classList.contains('sts-indentation-colored-guides'),false);
    assert.equal(doc.body.classList.contains('sts-indentation-compact-lists'),false);
    assert.equal(doc.body.style.getPropertyValue('--sts-outline-line-width'),'1.7px');
  }
  finish();await saving;plugin.saveData=async()=>{};
  sandbox.activeDocument=main;
  await plugin.updateSettings({showGuides:true,showFoldArrows:true,compactLists:true});
  assert.equal(popout.body.classList.contains('sts-indentation-guides-enabled'),true);
  assert.equal(popout.body.classList.contains('sts-indentation-compact-lists'),true);
  await plugin.updateSettings({enableIndentation:false});
  for(const doc of [main,popout])assert.equal(doc.body.classList.contains('sts-indentation-guides-enabled'),false);
  plugin.onunload();
  for(const doc of [main,popout])assert.equal(doc.body.style.getPropertyValue('--sts-outline-line-width'),undefined);
});
test('reading guides bridge direct and wrapped horizontal rules in one segment',()=>{
  const {plugin}=setup();
  const block = (kind, top, bottom) => ({
    isConnected: true,
    getClientRects: () => [{}],
    matches: selector => selector === 'hr, .el-hr' && (kind === 'hr' || kind === 'el-hr'),
    querySelector: selector => kind === 'wrapped' && selector === ':scope > hr' ? {} : null,
    getBoundingClientRect: () => ({ left: 0, top, bottom }),
    setAttribute() {},
    toggleAttribute(name, value) { this[name] = value; },
    hasAttribute(name) { return this[name] === true; },
    style: {
      values: {},
      setProperty(k, v) { this.values[k] = v; },
      removeProperty(k) { delete this.values[k]; }
    }
  });
  for (const kind of ['hr', 'el-hr', 'wrapped']) {
    const previous = block('p', 0, 20), separator = block(kind, 30, 32), next = block('p', 60, 90);
    plugin.updateReadingBlocks([previous, separator, next], {});
    assert.equal(next.style.values['--sts-outline-extend-before'], '40px');
  }
});

test('reading guides keep offscreen heading ancestry without measuring virtual spacers', () => {
  const { plugin, main, sandbox } = setup();
  const container = { children: [], querySelectorAll: () => [] };
  const attribute = 'data-sts-outline-depth';
  const extension = '--sts-outline-extend-before';
  class Block {
    constructor(tagName, className, rect) {
      this.tagName = tagName;
      this.rect = rect;
      this.isConnected = rect !== null;
      this.classList = { contains: name => name === className };
      this.attributes = new Map();
      this.styles = new Map();
      this.style = {
        setProperty: (name, value) => this.styles.set(name, value),
        removeProperty: name => this.styles.delete(name)
      };
    }
    matches(selector) { return selector.split(',').includes(this.tagName.toLowerCase()); }
    closest(selector) {
      return this.isConnected && selector === '.markdown-preview-sizer' ? container : null;
    }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    getClientRects() { return this.isConnected ? [this.rect] : []; }
    getBoundingClientRect() { return this.rect ?? { left: 0, top: 0, bottom: 0 }; }
    setAttribute(name, value) { this.attributes.set(name, value); }
    toggleAttribute() {}
    hasAttribute(name) { return this.attributes.has(name); }
    prepend() {}
    ownerDocument = { createElement: () => ({ setAttribute() {} }) };
  }
  sandbox.HTMLElement = Block;
  main.querySelectorAll = () => [container];
  sandbox.activeDocument = main;
  plugin.app.workspace.iterateAllLeaves = () => {};
  const root = new Block('H1', '', null);
  const child = new Block('H2', '', null);
  const spacer = new Block('DIV', 'markdown-preview-pusher', { left: 10, top: -3000, bottom: -3000 });
  const first = new Block('P', '', { left: 10, top: 10, bottom: 30 });
  const second = new Block('P', '', { left: 10, top: 45, bottom: 65 });
  const renderer = { sections: [root, child, first, second].map(el => ({ el })) };
  plugin.app.workspace.getLeavesOfType = () => [{ view: { modes: { preview: { renderer } } } }];
  container.children = [spacer, first, second];

  plugin.updateReadingViews();

  assert.equal(first.attributes.get(attribute), '2');
  assert.equal(second.attributes.get(attribute), '2');
  assert.equal(first.styles.get(extension), undefined);
  assert.equal(second.styles.get(extension), '15px');
  assert.equal(spacer.attributes.has(attribute), false);
});
