// backend/services/executiveSyncQueue.js
// Singleton: importado por server.js (cron) e routes/executivo.js (API)
// Node.js garante a mesma instância para todos os importadores

export const executiveSyncState = {
	isRunning:   false,
	isQueued:    false,
	triggeredBy: null,   // 'cron' | 'manual'
	startedAt:   null,
	lastRunAt:   null,
	lastStatus:  null,   // 'success' | 'partial' | 'error'
	lastError:   null,
	currentStep: null,
	stepErrors:  [],     // [{ empresa, rotina, error }]
};

let _runFn = null;

export function registerSyncRunner(fn) {
	_runFn = fn;
}

export function enqueueExecutiveSync(triggeredBy = "manual") {
	if (executiveSyncState.isRunning) {
		if (!executiveSyncState.isQueued) {
			executiveSyncState.isQueued = true;
			console.log(`[executivo/queue] Sync em execução — enfileirando requisição de ${triggeredBy}`);
		}
		return "queued";
	}

	if (!_runFn) throw new Error("Sync runner não registrado");

	executiveSyncState.isRunning   = true;
	executiveSyncState.isQueued    = false;
	executiveSyncState.triggeredBy = triggeredBy;
	executiveSyncState.startedAt   = new Date().toISOString();
	executiveSyncState.currentStep = null;
	executiveSyncState.lastError   = null;
	executiveSyncState.stepErrors  = [];

	_runFn()
		.then(() => {
			const errs = executiveSyncState.stepErrors;
			executiveSyncState.lastStatus = errs.length === 0 ? "success" : "partial";
			if (errs.length) {
				executiveSyncState.lastError = `${errs.length} etapa(s) com erro`;
			}
			console.log(`[executivo/queue] Sync concluído — status: ${executiveSyncState.lastStatus}`);
		})
		.catch((err) => {
			executiveSyncState.lastStatus = "error";
			executiveSyncState.lastError  = err.message;
			console.error("[executivo/queue] Sync abortado com erro fatal:", err.message);
		})
		.finally(() => {
			executiveSyncState.isRunning   = false;
			executiveSyncState.lastRunAt   = new Date().toISOString();
			executiveSyncState.currentStep = null;

			if (executiveSyncState.isQueued) {
				executiveSyncState.isQueued = false;
				console.log("[executivo/queue] Executando sync enfileirado...");
				setTimeout(() => enqueueExecutiveSync("manual"), 500);
			}
		});

	return "started";
}
