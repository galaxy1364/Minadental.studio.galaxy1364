import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * MinaDental Persistent Multi-Agent Swarm QA Orchestrator (MD-SWARM-GATE-001)
 * Runs specialized engineering agent groups sequentially with hard fail-fast locks
 * so Security/RBAC, Clinical/Palmer, Scheduling/Patients, Finance/Cheques/Installments,
 * Offline/Cloud Sync, Design/Mobile, and 100k-Scale tests remain permanently active.
 */
export const AGENT_GROUPS = [
  {
    groupId: 'MD-AGENT-SEC-000001',
    title: 'Security, Multi-User RBAC, Auth & Live Server Penetration',
    tests: [
      'src/__tests__/clinicSystem.test.ts',
      'src/__tests__/clinic360.api.test.ts',
      'src/__tests__/mdWp0028.patientsPentestDbConcurrencyOffline.test.ts',
      'src/__tests__/mdWp0033.multiUserRbacOfflineCloudThousandsFuzzAgents360.test.tsx',
      'src/__tests__/mdWp0036.googleDriveImmutableRealtimeBackupRbacAudit360.test.tsx',
      'src/__tests__/mdWp0037.totalClinicRbacSyncBatchShareChaosUnboundedLock360.test.tsx',
      'src/__tests__/mdWp0038.millionFuzzFullModulesRbacServerCloudLocal360.test.tsx',
    ],
  },
  {
    groupId: 'MD-AGENT-CLINICAL-FINANCE-000001',
    title: 'Clinical Palmer Chart, Treatments, Finance, 6 Doctor Share Models, Lab, Implant & Reminders',
    tests: [
      'src/__tests__/clinic360.invariants.test.ts',
      'src/__tests__/mdWp0006.test.tsx',
      'src/__tests__/mdWp0008.test.tsx',
      'src/__tests__/mdWp0032.treatmentsAppointmentsPatientsEcosystemUltraHeavy360.test.tsx',
      'src/__tests__/mdWp0034.allModulesOneByOneBatchTeethPaymentsFuzzAgents360.test.tsx',
      'src/__tests__/mdWp0035.frameless3dLogoAllModulesRbacCloudLocalScale360.test.tsx',
    ],
  },
  {
    groupId: 'MD-AGENT-SCHED-PATIENTS-000001',
    title: 'Multi-Chair Appointments, Patients Ecosystem, Zero-Error Locks & Unbounded Stress',
    tests: [
      'src/__tests__/mdWp0022.appointments360.test.tsx',
      'src/__tests__/mdWp0023.appointmentsEngineStress.test.tsx',
      'src/__tests__/mdWp0024.appointmentsFullUiE2E.test.tsx',
      'src/__tests__/mdWp0025.appointmentsEcosystem360.test.tsx',
      'src/__tests__/mdWp0026.patientsEngineSecurityScale.test.tsx',
      'src/__tests__/mdWp0027.patientsFullUiEcosystem360.test.tsx',
      'src/__tests__/mdWp0029.patientsBackupA11yMemoryLayout.test.tsx',
      'src/__tests__/mdWp0030.zeroErrorCrossModuleServerLockTimezoneChaos.test.tsx',
      'src/__tests__/mdWp0031.ultraHeavyUnboundedPatientsAppointments.test.tsx',
    ],
  },
  {
    groupId: 'MD-AGENT-DESIGN-MOBILE-000001',
    title: 'Design Intelligence, Visual Regression, RTL Calm UI & Mobile PWA/APK/IPA Readiness',
    tests: [
      'src/__tests__/mdWp0012.test.tsx',
      'src/__tests__/mdWp0018.test.tsx',
      'src/__tests__/mdWp0021.test.tsx',
    ],
  },
];

export function runMultiAgentSwarmGate(rootDir = process.cwd()) {
  const startedAt = Date.now();
  const report = [];

  for (const group of AGENT_GROUPS) {
    const existingFiles = group.tests.filter((rel) => fs.existsSync(path.resolve(rootDir, rel)));
    if (existingFiles.length === 0) {
      throw new Error(`SWARM_GATE_FAILURE: No test files found for agent group ${group.groupId}`);
    }
    const groupStart = Date.now();
    execSync(`npx vitest run ${existingFiles.join(' ')} --testTimeout=20000 --no-color`, {
      cwd: rootDir,
      stdio: 'inherit',
    });
    report.push({
      groupId: group.groupId,
      title: group.title,
      suitesExecuted: existingFiles.length,
      durationMs: Date.now() - groupStart,
      status: 'PASSED',
    });
  }

  // Run Research & Mobile Packaging Gates
  execSync('node scripts/research-gate.mjs', { cwd: rootDir, stdio: 'inherit' });
  execSync('node scripts/mobile-package.mjs', { cwd: rootDir, stdio: 'inherit' });

  const summary = {
    status: 'MULTI_AGENT_SWARM_GATE_PASSED',
    totalGroups: report.length,
    totalDurationMs: Date.now() - startedAt,
    groups: report,
  };
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  try {
    runMultiAgentSwarmGate();
  } catch (err) {
    console.error('[MinaDental Multi-Agent Swarm Gate] FAILED:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
