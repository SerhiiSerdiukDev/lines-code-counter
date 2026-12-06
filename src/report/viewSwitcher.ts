/**
 * The report's own browser script (sad.md §4 Report UI architecture). Static text with no
 * repository data inside it: it reads the `lcc-data` block, draws both charts with the inlined
 * Chart.js, and on a switch selects another precomputed view. It computes no figure (ADR-0006).
 */
export const VIEW_SWITCHER = `(function () {
  'use strict';
  var data = JSON.parse(document.getElementById('lcc-data').textContent);
  // Paul Tol's colour-blind-safe "muted" scheme plus black, with its three lightest colours
  // darkened so every series, Others included, has at least 3:1 contrast on white (review G-09).
  // Line series also vary their dash, shown in the legend too, so no two series differ by colour
  // alone (review F-22).
  var PALETTE = ['#332288', '#0077bb', '#228899', '#117733', '#999933', '#aa7700', '#cc6677', '#882255', '#aa4499', '#000000'];
  var DASHES = [[], [6, 3], [2, 2], [10, 3, 2, 3]];
  var OTHERS = '#6e7781';
  var DIMENSION_NAMES = { fileType: 'file type', author: 'author' };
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
        borderDash: type === 'line' && !series.isOthers ? DASHES[i % DASHES.length] : [],
        pointRadius: view.periods.length > 36 ? 0 : 2,
        fill: false
      };
    });
  }

  function describeView(title, view) {
    var range = view.periods.length === 0 ? '' : ', ' + view.periods[0] + ' to ' + view.periods[view.periods.length - 1];
    return title + ': ' + view.granularity + ' by ' + DIMENSION_NAMES[view.dimension] + range +
      (view.incompleteLastPeriod ? ' (the last year is incomplete)' : '');
  }

  function setup(name, type) {
    var state = { granularity: 'monthly', dimension: 'fileType' };
    var canvas = document.getElementById('chart-' + name);
    var controls = document.querySelector('.controls[data-chart="' + name + '"]');
    var note = document.querySelector('[data-incomplete-for="' + name + '"]');
    var title = canvas.getAttribute('aria-label');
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
        plugins: type === 'line'
          ? { legend: { labels: { usePointStyle: true, pointStyle: 'line', pointStyleWidth: 40 } } }
          : {},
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
      canvas.setAttribute('aria-label', describeView(title, view));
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
