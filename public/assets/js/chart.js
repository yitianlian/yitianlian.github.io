// The HTML table is the source of truth. Leave it open if the plot cannot be drawn.
function svg(parent, tag, attributes, text = '') {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.textContent = text;
  parent.append(node);
  return node;
}

// Keep the same scale when toggling series or switching to bars. Always include zero.
function scale(values) {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const target = (max - min || 1) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step = magnitude * [1, 2, 2.5, 5, 10].find(n => magnitude * n >= target);
  const start = Math.floor(min / step);
  const end = Math.ceil(max / step) || (min ? 0 : 5);
  const ticks = Array.from({length: end - start + 1}, (_, i) => Number(((start + i) * step).toPrecision(10)));
  return {ticks, low: ticks[0], high: ticks.at(-1)};
}

function chart(figure) {
  const rows = Array.from(figure.querySelectorAll('tbody tr'), row => Array.from(row.cells, cell => cell.textContent));
  const series = [...figure.querySelectorAll('.chart-key button')];
  const values = rows.flatMap(row => row.slice(1).filter(v => v !== '—').map(Number));
  if (!values.length || !values.every(Number.isFinite) || series.length > 4) return;

  const {ticks, low, high} = scale(values);
  const types = figure.querySelector('.chart-types');
  const track = figure.querySelector('.chart-track');
  const plot = track.querySelector('svg');
  const [previous, next] = figure.querySelectorAll('.chart-index button');
  const label = figure.querySelector('.chart-index span');
  const unit = figure.querySelector('small')?.textContent.slice(1, -1) || '';
  const names = series.map(button => button.querySelector('span').textContent);
  // Reserve the widest value so pointer tracking cannot reflow the legend.
  series.forEach((button, i) => {
    const widest = Math.max(...rows.map(row => row[i + 1].length));
    button.querySelector('b').style.minWidth = Math.min(12, widest) + 'ch';
  });
  const last = rows.length - 1;
  const visible = i => series[i].getAttribute('aria-pressed') === 'true';
  let point = last;
  let firstX, spacing, cursor;

  function inspect(index) {
    point = Math.max(0, Math.min(last, index));
    const row = rows[point];
    const description = [row[0]];
    series.forEach((button, i) => {
      const value = row[i + 1];
      button.querySelector('b').textContent = visible(i) ? value : '';
      if (visible(i)) description.push(names[i] + ' ' + value + (value === '—' ? '' : unit));
    });
    label.textContent = row[0];
    previous.disabled = point === 0;
    next.disabled = point === last;
    track.setAttribute('aria-valuenow', point + 1);
    track.setAttribute('aria-valuetext', description.join(', '));
    cursor.setAttribute('transform', 'translate(' + (firstX + point * spacing) + ' 0)');
    for (const marker of plot.querySelectorAll('[data-point]')) {
      marker.classList.toggle('selected', Number(marker.dataset.point) === point);
    }
  }

  function draw() {
    const active = series.map((_, i) => i).filter(visible);
    const bars = figure.dataset.type === 'bar';
    for (const button of types.children) button.setAttribute('aria-pressed', (button.dataset.type === 'bar') === bars);
    series.forEach((button, i) => button.setAttribute('aria-disabled', active.length === 1 && visible(i)));
    const width = track.clientWidth;
    const height = track.clientHeight;
    const bottom = height - 30;
    const tickLabels = ticks.map(n => String(n).length > 8 ? n.toExponential(1) : String(n));
    const left = Math.max(...tickLabels.map(n => n.length)) * 7.5 + 16;
    const right = width - 12;
    const step = (right - left) / (bars || !last ? rows.length : last);
    spacing = step;
    firstX = left + (bars || !last ? step / 2 : 0);
    const x = i => firstX + i * step;
    const y = value => bottom - (value - low) / (high - low) * (bottom - 14);

    plot.replaceChildren();
    ticks.forEach((tick, i) => {
      svg(plot, 'line', {x1: left, x2: right, y1: y(tick), y2: y(tick), class: tick ? 'grid' : 'zero'});
      svg(plot, 'text', {x: left - 10, y: y(tick) + 4, 'text-anchor': 'end'}, tickLabels[i]);
    });
    // Sparse labels on small screens. The active label below is always unabridged.
    const interval = Math.max(1, Math.ceil(76 / step));
    rows.forEach(([name], i) => {
      if (i !== last && (i % interval || last - i < interval * .75)) return;
      const short = Array.from(name);
      const text = short.length > 6 ? short.slice(0, 5).join('') + '…' : name;
      const anchor = x(i) > width - 40 ? 'end' : x(i) < 40 ? 'start' : 'middle';
      svg(plot, 'text', {x: x(i), y: height - 7, 'text-anchor': anchor}, text);
    });

    cursor = svg(plot, 'g', {class: 'cursor'});
    svg(cursor, 'line', {y1: 10, y2: bottom});
    active.forEach((i, position) => {
      const group = svg(plot, 'g', {style: 'color:var(--viz-' + (i + 1) + ')'});
      const barWidth = Math.min(36, step * .72 / active.length);
      let path = '';
      let join = false;
      rows.forEach((row, j) => {
        const value = row[i + 1];
        if (value === '—') {
          join = false;
          return;
        }
        const px = x(j);
        const py = y(Number(value));
        if (bars) {
          svg(group, 'rect', {
            x: px + (position - active.length / 2) * barWidth + 1, y: Math.min(py, y(0)),
            width: Math.max(1, barWidth - 2), height: Math.abs(py - y(0)), rx: 2, 'data-point': j
          });
        } else {
          path += (join ? 'L' : 'M') + px + ' ' + py;
          join = true;
          svg(group, 'circle', {cx: px, cy: py, r: 3, 'data-point': j});
        }
      });
      if (path) {
        const line = svg(group, 'path', {d: path, 'stroke-dasharray': ['none', '7 4', '2 4', '10 4 2 4'][i]});
        group.prepend(line);
      }
    });
    inspect(point);
  }

  types.hidden = false;
  figure.querySelector('.chart-plot').hidden = false;
  figure.querySelector('details').open = false;
  for (const button of types.children) button.onclick = () => {
    figure.dataset.type = button.dataset.type;
    draw();
  };
  series.forEach((button, i) => {
    button.onclick = () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      button.setAttribute('aria-pressed', !visible(i));
      draw();
    };
  });
  previous.onclick = () => inspect(point - 1);
  next.onclick = () => inspect(point + 1);
  track.onkeydown = event => {
    const keys = {Home: 0, End: last, ArrowRight: point + 1, ArrowUp: point + 1, ArrowLeft: point - 1, ArrowDown: point - 1};
    if (!(event.key in keys)) return;
    event.preventDefault();
    inspect(keys[event.key]);
  };
  track.onpointerdown = track.onpointermove = event => {
    const index = Math.round((event.clientX - track.getBoundingClientRect().left - firstX) / spacing);
    if (index !== point) inspect(index);
  };
  draw();
  new ResizeObserver(draw).observe(track);
}

if ('ResizeObserver' in window) document.querySelectorAll('.article-chart').forEach(chart);
