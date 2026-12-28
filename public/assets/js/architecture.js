// Each panel is a complete static diagram and ordered explanation before enhancement.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motionOff = () => reduced.matches || document.documentElement.hasAttribute('data-paused');

function setup(figure) {
  const zh = (figure.lang || document.documentElement.lang || '').startsWith('zh');
  const labels = zh
    ? { play: '演示', pause: '暂停', resume: '继续' }
    : { play: 'Play', pause: 'Pause', resume: 'Resume' };
  const play = figure.querySelector('.flow-play');
  const variants = figure.querySelector('.flow-variants');
  const panels = [...figure.querySelectorAll('.flow-panel')];
  let timer;
  let resumable = false;
  let panel;

  function stop(pause = false) {
    resumable = pause && Boolean(timer);
    clearInterval(timer);
    timer = undefined;
    play.classList.remove('playing');
    play.querySelector('b').textContent = resumable ? labels.resume : labels.play;
  }

  function select(index) {
    const note = panel.notes[index];
    const nodes = note.dataset.nodes.split(' ');
    const edges = note.dataset.edges.split(' ');
    panel.index = index;
    panel.notes.forEach((item, i) => item.setAttribute('aria-hidden', i !== index));
    panel.steps.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
    panel.nodes.forEach(node => node.classList.toggle('active', nodes.includes(node.dataset.node)));
    const blocked = panel.edges.find(el => Number(el.dataset.blocked) === index + 1)?.dataset.edge;
    for (const edge of panel.edges) {
      const order = edges.indexOf(edge.dataset.edge);
      edge.style.setProperty('--delay', Math.max(0, order) * 550 + 'ms');
      edge.classList.toggle('active', order >= 0);
      edge.classList.toggle('blocked', edge.dataset.edge === blocked);
    }
  }

  function group(container, choose) {
    container.hidden = false;
    const buttons = [...container.children];
    buttons.forEach((button, index) => {
      button.addEventListener('click', () => { stop(); choose(index); });
      button.addEventListener('keydown', event => {
        const positions = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1 };
        if (!Object.hasOwn(positions, event.key)) return;
        event.preventDefault();
        const next = buttons[(buttons.length + positions[event.key]) % buttons.length];
        next.focus();
        next.click();
      });
    });
    return buttons;
  }

  const views = panels.map(element => {
    const notes = [...element.querySelectorAll('.flow-notes li')];
    const nodes = [...element.querySelectorAll('.flow-node')];
    const edges = [...element.querySelectorAll('[data-edge]')];
    const steps = group(element.querySelector('.flow-steps'), select);
    for (const node of nodes) {
      const i = Number(node.dataset.step) - 1;
      node.disabled = false;
      node.title = steps[i].textContent;
      node.addEventListener('click', () => { stop(); select(i); });
    }
    return { element, notes, nodes, edges, steps, index: Number(element.dataset.initial) - 1 };
  });
  function show(index) {
    panel = views[index];
    views.forEach(({element}, i) => {
      element.hidden = i !== index;
      choices[i]?.setAttribute('aria-pressed', i === index);
    });
    select(panel.index);
  }
  const choices = variants ? group(variants, show) : [];
  figure.dataset.ready = '';
  show(0);

  play.hidden = motionOff();
  play.addEventListener('click', () => {
    if (timer) return stop(true);
    if (motionOff()) return;
    if (!resumable) select(0);
    play.classList.add('playing');
    play.querySelector('b').textContent = labels.pause;
    timer = setInterval(() => {
      select(panel.index + 1);
      if (panel.index === panel.notes.length - 1) stop();
    }, 4500);
  });
  reduced.addEventListener('change', () => { stop(); play.hidden = motionOff(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) stop(); });
    observer.observe(figure);
  }
  for (const link of figure.querySelectorAll('.flow-notes a')) {
    link.addEventListener('click', () => {
      stop();
      const details = document.getElementById(link.hash.slice(1));
      if (details?.matches('details')) details.open = true;
    });
  }
}

document.querySelectorAll('.architecture').forEach(setup);
