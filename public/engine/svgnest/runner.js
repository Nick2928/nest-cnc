/* NEST CNC host for the original MIT-licensed SVGnest engine. */
(function () {
  "use strict";

  var origin = window.location.origin;
  var active = false;

  function send(type, jobId, data) {
    window.parent.postMessage(Object.assign({
      source: "nest-cnc-svgnest",
      type: type,
      jobId: jobId
    }, data || {}), origin);
  }

  function wait(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  function serializeSheets(svgList, widthMm, heightMm) {
    var serializer = new XMLSerializer();
    return svgList.map(function (svg) {
      var output = svg.cloneNode(true);
      // SVGnest internally writes pixel units. Restore the job's physical sheet units.
      output.setAttribute("width", Number(widthMm) + "mm");
      output.setAttribute("height", Number(heightMm) + "mm");
      return serializer.serializeToString(output);
    });
  }

  async function runJob(job) {
    if (active) {
      send("error", job.jobId, { message: "SVGnest is already processing a job." });
      return;
    }
    active = true;
    var startedAt = Date.now();
    var best = null;

    try {
      var settings = job.settings || {};
      window.SvgNest.config({
        curveTolerance: 0.05,
        spacing: Math.max(0, Number(settings.partSpacing) || 0),
        edgeSpacing: Math.max(0, Number(settings.edgeSpacing) || 0),
        maxSheets: Math.min(100, Math.max(1, Math.floor(Number(settings.maxSheets) || 10))),
        rotations: Math.min(360, Math.max(1, Math.floor(Number(settings.rotations) || 4))),
        populationSize: Math.min(40, Math.max(4, Math.floor(Number(settings.populationSize) || 12))),
        mutationRate: Math.min(50, Math.max(1, Math.floor(Number(settings.mutationRate) || 10))),
        useHoles: settings.useHoles !== false,
        exploreConcave: settings.exploreConcave === true
      });

      var svg = window.SvgNest.parsesvg(job.svg);
      var bin = svg.querySelector("#nest-bin");
      if (!bin) throw new Error("SVGnest could not find the material sheet outline.");
      window.SvgNest.setbin(bin);

      var timeLimitMs = Math.min(300, Math.max(1, Number(settings.seconds) || 10)) * 1000;
      var drainLimitMs = 60000;

      window.SvgNest.start(function (percent) {
        send("progress", job.jobId, {
          elapsedSeconds: (Date.now() - startedAt) / 1000,
          progress: Number.isFinite(percent) ? Math.max(0, Math.min(1, percent)) : 0
        });
      }, function (svgList, efficiency, placed, total) {
        if (!svgList || !svgList.length) return;
        best = {
          sheets: serializeSheets(svgList, settings.widthMm, settings.heightMm),
          efficiency: Number(efficiency) || 0,
          placed: Number(placed) || 0,
          total: Number(total) || 0,
          elapsedSeconds: (Date.now() - startedAt) / 1000
        };
        send("best", job.jobId, {
          placed: best.placed,
          total: best.total,
          sheets: best.sheets.length,
          efficiency: best.efficiency,
          elapsedSeconds: best.elapsedSeconds
        });
      });

      await wait(timeLimitMs);
      window.SvgNest.stop();

      var drainStarted = Date.now();
      while (window.SvgNest.inFlight && Date.now() - drainStarted < drainLimitMs) {
        await wait(100);
      }

      if (!best) {
        throw new Error("SVGnest did not return a placement. Try fewer parts, fewer rotations, or a longer search.");
      }

      send("done", job.jobId, {
        result: Object.assign({}, best, {
          timedOutWhileFinishing: Boolean(window.SvgNest.inFlight),
          searchTimeLimitSeconds: timeLimitMs / 1000
        })
      });
    } catch (error) {
      window.SvgNest.stop();
      send("error", job.jobId, {
        message: error instanceof Error ? error.message : String(error)
      });
    } finally {
      active = false;
    }
  }

  window.addEventListener("message", function (event) {
    if (event.origin !== origin || event.source !== window.parent) return;
    var message = event.data;
    if (!message || message.source !== "nest-cnc" || message.type !== "run") return;
    void runJob(message);
  });

  send("ready", null, { engine: "SVGnest", engineVersion: "2019-04-11" });
})();
