/**
 * The report's own browser script (sad.md §4 Report UI architecture). Static text with no
 * repository data inside it: it reads the `lcc-data` block, draws both charts with the inlined
 * Chart.js, and on a switch selects another precomputed view. It computes no figure (ADR-0006).
 */
export const VIEW_SWITCHER = `(function () {
  'use strict';
  var data = JSON.parse(document.getElementById('lcc-data').textContent);
  var PALETTE = ['#0969da', '#cf222e', '#1a7f37', '#bf8700', '#8250df', '#1b7c83', '#bc4c00', '#d6336c', '#57606a', '#2da44e'];
  var OTHERS = '#afb8c1';
  var charts = {};

  function viewName(granularity, dimension) {
    return granularity + (dimension === 'fileType' ? 'FileType' : 'Author');
  }

  function labelsOf(view) {
    var last = view.periods.length - 1;
    return view.periods.map(function (period, i) {
      return view.incompleteLastPeriod && i === last ? period + ' (incomplete)' : period;
    });
  }

  function datasetsOf(view, type) {
    return view.series.map(function (series, i) {
      var colour = series.isOthers ? OTHERS : PALETTE[i % PALETTE.length];
      return {
        label: series.label,
        data: series.values.slice(),
        borderColor: colour,
        backgroundColor: colour,
        borderWidth: type === 'line' ? 2 : 0,
        pointRadius: view.periods.length > 36 ? 0 : 2,
        fill: false
      };
    });
  }

  function setup(name, type) {
    var state = { granularity: 'monthly', dimension: 'fileType' };
    var canvas = document.getElementById('chart-' + name);
    var controls = document.querySelector('.controls[data-chart="' + name + '"]');
    var note = document.querySelector('[data-incomplete-for="' + name + '"]');
    var scales = type === 'bar'
      ? { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }
      : { y: { beginAtZero: true } };
    var chart = new Chart(canvas, {
      type: type,
      data: { labels: [], datasets: [] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        scales: scales
      }
    });

    function render() {
      var key = viewName(state.granularity, state.dimension);
      var view = data.views[key];
      chart.data.labels = labelsOf(view);
      chart.data.datasets = datasetsOf(view, type);
      chart.update();
      canvas.setAttribute('data-view', key);
      note.hidden = !view.incompleteLastPeriod;
      controls.querySelectorAll('button').forEach(function (button) {
        var pressed = button.getAttribute('data-granularity') === state.granularity ||
          button.getAttribute('data-dimension') === state.dimension;
        button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      });
    }

    controls.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button) return;
      var granularity = button.getAttribute('data-granularity');
      var dimension = button.getAttribute('data-dimension');
      if (granularity) state.granularity = granularity;
      if (dimension) state.dimension = dimension;
      render();
    });

    render();
    charts[name] = chart;
  }

  setup('line', 'line');
  setup('stacked', 'bar');
  window.lccCharts = charts;
})();
`;
