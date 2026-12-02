const disabledMessage = 'Automated dose confirmation is disabled. Medication activity must come from an authenticated patient or nurse action.';

async function processPatientIntakes() {
  throw new Error(disabledMessage);
}

function startIntakeWorker() {
  throw new Error(disabledMessage);
}

module.exports = { startIntakeWorker, processPatientIntakes };
