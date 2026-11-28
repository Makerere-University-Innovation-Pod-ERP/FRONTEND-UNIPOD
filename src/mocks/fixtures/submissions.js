const sectorSeed = (id, name, whatsapp = null) => ({
  id,
  name,
  notificationEmail: `${id}@unipod.test`,
  whatsapp,
  active: true,
  version: 1,
  createdAt: '2026-09-01',
  updatedAt: '2026-09-01',
});

export const sectors = [
  sectorSeed('sec-1', 'Technical Assessment', '+256700111222'),
  sectorSeed('sec-2', 'Research & Innovation'),
  sectorSeed('sec-3', 'Academic Department', '+256700333444'),
  sectorSeed('sec-4', 'Intellectual Property'),
];

export const submissions = [
  { id: 'IH-26031', code: 'STU-2026-001', category: 'student', title: 'Smart Irrigation Monitoring System', purpose: 'Improve water efficiency for local growers.', problemAddressed: 'Manual irrigation schedules do not account for changing soil moisture.', registeredBy: 'Sarah Kintu', submitterId: 'lydia.n', receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: 'S24/1048', programme: 'BSc Agricultural Engineering', supervisor: 'Dr. Isaac Mugisha', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-1', responsibleSectorName: 'Technical Assessment', stage: 'UNDER_REVIEW', receivedAt: '2026-10-08', forwardedAt: '2026-10-17', createdAt: '2026-10-08', updatedAt: '2026-10-17', version: 3 },
  { id: 'IH-26030', code: null, category: 'general', title: 'Community Waste-to-Energy Initiative', purpose: 'Reduce landfill waste and create local energy.', problemAddressed: 'Markets lack a reliable pathway for organic waste.', registeredBy: 'Sarah Kintu', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: null, responsibleSectorName: null, stage: 'FACT_FINDING', receivedAt: '2026-10-07', forwardedAt: null, createdAt: '2026-10-07', updatedAt: '2026-10-16', version: 1 },
  { id: 'IH-26029', code: 'STU-2026-002', category: 'student', title: 'Maternal Health Follow-up Platform', purpose: 'Improve continuity of postnatal care.', problemAddressed: 'Follow-up visits can be missed when records are fragmented.', registeredBy: 'Sarah Kintu', submitterId: 'brian.s', receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: 'S23/0872', programme: 'BSc Information Systems', supervisor: 'Ms. Joan Nakato', recommendationLetterStatus: 'submitted', responsibleSectorId: 'sec-3', responsibleSectorName: 'Academic Department', stage: 'REFINEMENT_REQUESTED', receivedAt: '2026-10-05', forwardedAt: '2026-10-11', createdAt: '2026-10-05', updatedAt: '2026-10-16', version: 2, previousVersionSnapshot: { title: 'Maternal Health Follow-up Platform', purpose: 'Improve continuity of postnatal care.', problemAddressed: 'Follow-up visits can be missed when records are fragmented.' } },
  { id: 'IH-26028', code: null, category: 'general', title: 'Solar-Powered Cold Storage', purpose: 'Extend shelf life and improve market access.', problemAddressed: 'Post-harvest losses rise where cold storage is unavailable.', registeredBy: 'Joseph Lwanga', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: null, responsibleSectorName: null, stage: 'FORWARDED', receivedAt: '2026-10-03', forwardedAt: '2026-10-15', createdAt: '2026-10-03', updatedAt: '2026-10-15', version: 1 },
  { id: 'IH-26025', code: null, category: 'general', title: 'Accessible Market Price Bulletin', purpose: 'Support more informed selling decisions.', problemAddressed: 'Price updates are often delayed or inaccessible.', registeredBy: 'Joseph Lwanga', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: null, responsibleSectorName: null, stage: 'FACT_FINDING', receivedAt: '2026-09-27', forwardedAt: null, createdAt: '2026-09-27', updatedAt: '2026-10-13', version: 1 },
  { id: 'IH-26024', code: 'STU-2026-005', category: 'student', title: 'Low-cost Water Quality Alert', purpose: 'Make early water-quality concerns easier to flag.', problemAddressed: 'Routine testing is not always available close to source.', registeredBy: 'Sarah Kintu', submitterId: 'david.k', receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: 'S23/0926', programme: 'BSc Environmental Science', supervisor: 'Dr. Jane Kasaija', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-2', responsibleSectorName: 'Research & Innovation', stage: 'UNDER_REVIEW', receivedAt: '2026-09-24', forwardedAt: '2026-10-01', createdAt: '2026-09-24', updatedAt: '2026-10-12', version: 2 },
  { id: 'IH-26026', code: 'STU-2026-004', category: 'student', title: 'Digital Heritage Preservation Project', purpose: 'Preserve and respectfully share local heritage.', problemAddressed: 'Valuable histories can be lost without consent-led preservation.', registeredBy: 'Joseph Lwanga', submitterId: 'noah.k', receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: 'S22/0641', programme: 'BA History', supervisor: 'Dr. Lydia Busingye', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-2', responsibleSectorName: 'Research & Innovation', stage: 'COMPLETED', receivedAt: '2026-09-29', forwardedAt: '2026-10-02', createdAt: '2026-09-29', updatedAt: '2026-10-14', version: 4 },
  { id: 'IH-26019', code: null, category: 'general', title: 'Mobile Vet Outreach Scheduler', purpose: 'Coordinate rural livestock health visits more reliably.', problemAddressed: 'Vet visits are arranged informally and often missed.', registeredBy: 'Joseph Lwanga', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: 'sec-1', responsibleSectorName: 'Technical Assessment', stage: 'FORWARDED', receivedAt: '2026-10-02', forwardedAt: '2026-10-14', createdAt: '2026-10-02', updatedAt: '2026-10-14', version: 1 },
  { id: 'IH-26018', code: 'STU-2026-008', category: 'student', title: 'Campus Bike-Share Scheduling Tool', purpose: 'Make shared bikes easier to find and reserve.', problemAddressed: 'Bikes sit idle in some zones while demand goes unmet in others.', registeredBy: 'Joseph Lwanga', submitterId: 'grace.n', receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: 'S23/0455', programme: 'BSc Computer Science', supervisor: 'Dr. Peter Oloya', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-3', responsibleSectorName: 'Academic Department', stage: 'FORWARDED', receivedAt: '2026-10-01', forwardedAt: '2026-10-13', createdAt: '2026-10-01', updatedAt: '2026-10-13', version: 1 },
  { id: 'IH-26020', code: 'STU-2026-007', category: 'student', title: 'Rainwater Harvesting Design Kit', purpose: 'Demonstrate accessible climate adaptation.', problemAddressed: 'Practical planning tools are limited in local classrooms.', registeredBy: 'Joseph Lwanga', submitterId: 'mark.w', receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: 'S22/0713', programme: 'BSc Civil Engineering', supervisor: 'Eng. Sarah Tendo', recommendationLetterStatus: 'not_required', responsibleSectorId: null, responsibleSectorName: null, stage: 'RECEIVED', receivedAt: '2026-10-18', forwardedAt: null, createdAt: '2026-10-18', updatedAt: '2026-10-18', version: 1 },
  // Service requests are the same /submissions resource as briefs (category:
  // 'service_request'), not a separate table — GET /me/submissions?tab=
  // filters this one array by category, matching the real backend (§5.4).
  // FURTHER_HANDLING (not UNDER_REVIEW/REFINEMENT_REQUESTED): a quick service
  // request goes straight to the department for fulfillment, never through
  // academic peer review — also keeps it out of the reviewer/fact-finding
  // queues, whose item schemas only know the student|general categories.
  { id: 'IH-26032', code: 'SRV-2026-001', category: 'service_request', title: 'Prepare acrylic prototype parts', purpose: 'Cut the enclosure pieces for a student prototype.', problemAddressed: null, registeredBy: 'Martha Akello', submitterId: 'brian.s', receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, serviceRequested: 'Laser cutting', serviceRequester: 'STUDENT', department: 'CNC & Carpentry', expectedResult: 'Acrylic enclosure pieces ready for assembly.', preferredAt: '2026-11-03T09:00:00.000Z', submitterPhone: '+256 700 222333', responsibleSectorId: null, responsibleSectorName: null, stage: 'FURTHER_HANDLING', receivedAt: '2026-10-20', forwardedAt: '2026-10-21', createdAt: '2026-10-19', updatedAt: '2026-10-21', version: 1 },
];

const stageHistoryFor = (submission) => [
  { fromStage: null, toStage: 'RECEIVED', changedBy: submission.receivingOfficer ?? 'Reception', changedAt: submission.receivedAt ?? submission.createdAt, note: null },
  ...(submission.stage !== 'RECEIVED' && submission.stage !== 'DRAFT'
    ? [{ fromStage: 'RECEIVED', toStage: submission.stage, changedBy: submission.registeredBy, changedAt: submission.updatedAt, note: null }]
    : []),
];

// Documents added after creation (via "Add document" / file upload) are kept
// here rather than on the submission record itself, since every submission
// already carries one synthetic seed document from toCaseFile() below.
export const documentsBySubmission = {};

export function toCaseFile(submission) {
  const sector = sectors.find((candidate) => candidate.id === submission.responsibleSectorId);
  return {
    submission: { ...submission, responsibleSectorWhatsapp: sector?.whatsapp ?? null },
    currentStage: submission.stage,
    reference: submission.code,
    documents: [{
      id: `doc-${submission.id}`,
      submissionId: submission.id,
      name: 'Project brief',
      status: 'Verified',
      fileReference: null,
      contentType: 'application/pdf',
      fileSize: 184320,
      originalFilename: 'project-brief.pdf',
      createdBy: submission.registeredBy,
      createdAt: submission.createdAt,
    }, ...(documentsBySubmission[submission.id] ?? [])],
    stageHistory: stageHistoryFor(submission),
    stepper: ['RECEIVED', 'REGISTERED', 'FACT_FINDING', 'UNDER_REVIEW', 'FORWARDED', 'COMPLETED'].map((stage, index, stages) => {
      const stageIndex = stages.indexOf(submission.stage);
      const resolvedIndex = stageIndex === -1
        ? (submission.stage === 'REFINEMENT_REQUESTED' ? stages.indexOf('UNDER_REVIEW') : stageIndex)
        : stageIndex;
      return {
        stage,
        state: index < resolvedIndex ? 'COMPLETE' : index === resolvedIndex ? 'CURRENT' : 'UPCOMING',
      };
    }),
    outcome: submission.stage === 'COMPLETED'
      ? { status: 'COMPLETED', decision: submission.outcomeDecision ?? 'Approved', note: submission.outcomeNote ?? null, decidedBy: null, decidedAt: null }
      : null,
    capabilities: {
      nextStep: { enabled: true, reason: null },
      saveOutcome: { enabled: submission.stage === 'COMPLETED', reason: submission.stage === 'COMPLETED' ? null : 'Outcome is recorded once review concludes.' },
      updateDocumentStatus: { enabled: true, reason: null },
    },
    transitionOptions: { allowedTransitions: nextStagesFor(submission.stage) },
  };
}

function nextStagesFor(stage) {
  const flow = {
    DRAFT: ['RECEIVED'],
    RECEIVED: ['REGISTERED'],
    REGISTERED: ['FACT_FINDING'],
    FACT_FINDING: ['FORWARDED', 'REFINEMENT_REQUESTED'],
    // FORWARDED -> FACT_FINDING is the department's decline/send-back path
    // (Assignment 5's acceptance criterion: "Decline/send-back return to
    // the coordinator, never straight to the submitter" — this stage model
    // has no separate coordinator stage, so FACT_FINDING is the closest
    // existing earlier stage; flagged as a mock-side assumption).
    FORWARDED: ['UNDER_REVIEW', 'FACT_FINDING'],
    UNDER_REVIEW: ['REFINEMENT_REQUESTED', 'FURTHER_HANDLING', 'COMPLETED'],
    REFINEMENT_REQUESTED: ['UNDER_REVIEW'],
    FURTHER_HANDLING: ['COMPLETED'],
  };
  return flow[stage] ?? [];
}
