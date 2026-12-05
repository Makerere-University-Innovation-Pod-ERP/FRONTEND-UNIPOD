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
  { id: 'IH-26031', code: 'STU-2026-001', category: 'student', title: 'Smart Irrigation Monitoring System', purpose: 'Improve water efficiency for local growers.', problemAddressed: 'Manual irrigation schedules do not account for changing soil moisture.', registeredBy: 'Sarah Kintu', submitterId: 'lydia.n', receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: 'S24/1048', programme: 'BSc Agricultural Engineering', supervisor: 'Dr. Isaac Mugisha', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-1', responsibleSectorName: 'Technical Assessment', stage: 'IN_REVIEW', receivedAt: '2026-10-08', forwardedAt: '2026-10-17', createdAt: '2026-10-08', updatedAt: '2026-10-17', version: 3 },
  { id: 'IH-26030', code: null, category: 'general', title: 'Community Waste-to-Energy Initiative', purpose: 'Reduce landfill waste and create local energy.', problemAddressed: 'Markets lack a reliable pathway for organic waste.', registeredBy: 'Sarah Kintu', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: null, responsibleSectorName: null, stage: 'IN_FACT_FINDING', receivedAt: '2026-10-07', forwardedAt: null, createdAt: '2026-10-07', updatedAt: '2026-10-16', version: 1 },
  { id: 'IH-26029', code: 'STU-2026-002', category: 'student', title: 'Maternal Health Follow-up Platform', purpose: 'Improve continuity of postnatal care.', problemAddressed: 'Follow-up visits can be missed when records are fragmented.', expectedResult: 'Fewer missed postnatal follow-up visits.', registeredBy: 'Sarah Kintu', submitterId: 'brian.s', receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: 'S23/0872', programme: 'BSc Information Systems', supervisor: 'Ms. Joan Nakato', recommendationLetterStatus: 'submitted', responsibleSectorId: 'sec-3', responsibleSectorName: 'Academic Department', stage: 'IMPROVEMENT_REQUESTED', receivedAt: '2026-10-05', forwardedAt: '2026-10-11', createdAt: '2026-10-05', updatedAt: '2026-10-16', version: 2, previousVersionSnapshot: { title: 'Maternal Health Follow-up Platform', purpose: 'Improve continuity of postnatal care.', problemAddressed: 'Follow-up visits can be missed when records are fragmented.' } },
  { id: 'IH-26028', code: null, category: 'general', title: 'Solar-Powered Cold Storage', purpose: 'Extend shelf life and improve market access.', problemAddressed: 'Post-harvest losses rise where cold storage is unavailable.', registeredBy: 'Joseph Lwanga', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: null, responsibleSectorName: null, stage: 'FORWARDED', receivedAt: '2026-10-03', forwardedAt: '2026-10-15', createdAt: '2026-10-03', updatedAt: '2026-10-15', version: 1 },
  { id: 'IH-26025', code: null, category: 'general', title: 'Accessible Market Price Bulletin', purpose: 'Support more informed selling decisions.', problemAddressed: 'Price updates are often delayed or inaccessible.', registeredBy: 'Joseph Lwanga', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: null, responsibleSectorName: null, stage: 'IN_FACT_FINDING', receivedAt: '2026-09-27', forwardedAt: null, createdAt: '2026-09-27', updatedAt: '2026-10-13', version: 1 },
  { id: 'IH-26024', code: 'STU-2026-005', category: 'student', title: 'Low-cost Water Quality Alert', purpose: 'Make early water-quality concerns easier to flag.', problemAddressed: 'Routine testing is not always available close to source.', registeredBy: 'Sarah Kintu', submitterId: 'david.k', receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: 'S23/0926', programme: 'BSc Environmental Science', supervisor: 'Dr. Jane Kasaija', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-2', responsibleSectorName: 'Research & Innovation', stage: 'IN_REVIEW', receivedAt: '2026-09-24', forwardedAt: '2026-10-01', createdAt: '2026-09-24', updatedAt: '2026-10-12', version: 2 },
  { id: 'IH-26026', code: 'STU-2026-004', category: 'student', title: 'Digital Heritage Preservation Project', purpose: 'Preserve and respectfully share local heritage.', problemAddressed: 'Valuable histories can be lost without consent-led preservation.', registeredBy: 'Joseph Lwanga', submitterId: 'noah.k', receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: 'S22/0641', programme: 'BA History', supervisor: 'Dr. Lydia Busingye', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-2', responsibleSectorName: 'Research & Innovation', stage: 'COMPLETED', receivedAt: '2026-09-29', forwardedAt: '2026-10-02', createdAt: '2026-09-29', updatedAt: '2026-10-14', version: 4 },
  { id: 'IH-26019', code: null, category: 'general', title: 'Mobile Vet Outreach Scheduler', purpose: 'Coordinate rural livestock health visits more reliably.', problemAddressed: 'Vet visits are arranged informally and often missed.', registeredBy: 'Joseph Lwanga', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: 'sec-1', responsibleSectorName: 'Technical Assessment', stage: 'FORWARDED', receivedAt: '2026-10-02', forwardedAt: '2026-10-14', createdAt: '2026-10-02', updatedAt: '2026-10-14', version: 1 },
  { id: 'IH-26018', code: 'STU-2026-008', category: 'student', title: 'Campus Bike-Share Scheduling Tool', purpose: 'Make shared bikes easier to find and reserve.', problemAddressed: 'Bikes sit idle in some zones while demand goes unmet in others.', registeredBy: 'Joseph Lwanga', submitterId: 'grace.n', receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: 'S23/0455', programme: 'BSc Computer Science', supervisor: 'Dr. Peter Oloya', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-3', responsibleSectorName: 'Academic Department', stage: 'FORWARDED', receivedAt: '2026-10-01', forwardedAt: '2026-10-13', createdAt: '2026-10-01', updatedAt: '2026-10-13', version: 1 },
  { id: 'IH-26020', code: 'STU-2026-007', category: 'student', title: 'Rainwater Harvesting Design Kit', purpose: 'Demonstrate accessible climate adaptation.', problemAddressed: 'Practical planning tools are limited in local classrooms.', registeredBy: 'Joseph Lwanga', submitterId: 'mark.w', receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: 'S22/0713', programme: 'BSc Civil Engineering', supervisor: 'Eng. Sarah Tendo', recommendationLetterStatus: 'not_required', responsibleSectorId: null, responsibleSectorName: null, stage: 'SUBMITTED', receivedAt: '2026-10-18', forwardedAt: null, createdAt: '2026-10-18', updatedAt: '2026-10-18', version: 1 },
  // Service requests are the same /submissions resource as briefs (category:
  // 'service_request'), not a separate table — GET /me/submissions?tab=
  // filters this one array by category, matching the real backend (§5.4).
  // IN_PROGRESS (not IN_REVIEW/IMPROVEMENT_REQUESTED): a quick service
  // request goes straight to the department for fulfillment, never through
  // academic peer review — also keeps it out of the reviewer/fact-finding
  // queues, whose item schemas only know the student|general categories.
  { id: 'IH-26032', code: 'SRV-2026-001', category: 'service_request', title: 'Prepare acrylic prototype parts', purpose: 'Cut the enclosure pieces for a student prototype.', problemAddressed: null, registeredBy: 'Martha Akello', submitterId: 'brian.s', receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, serviceRequested: 'Laser cutting', serviceRequester: 'STUDENT', department: 'CNC & Carpentry', expectedResult: 'Acrylic enclosure pieces ready for assembly.', preferredAt: '2026-11-03T09:00:00.000Z', submitterPhone: '+256 700 222333', responsibleSectorId: null, responsibleSectorName: null, stage: 'IN_PROGRESS', receivedAt: '2026-10-20', forwardedAt: '2026-10-21', createdAt: '2026-10-19', updatedAt: '2026-10-21', version: 1 },
  // The seven fixture rows below each cover one of the newly-introduced
  // stages (AWAITING_INFORMATION, READY_FOR_REVIEW, RESUBMITTED,
  // CONFIRMED_AS_PROJECT, AWAITING_PAYMENT, CLOSED), added with the 2026-11-29
  // stage-model reconciliation so none of them is completely untested.
  { id: 'IH-26033', code: null, category: 'general', title: 'Inclusive Learning Audio Notes', purpose: 'Turn lecture notes into audio for low-vision students.', problemAddressed: 'Printed notes are not accessible to every student.', registeredBy: 'Sarah Kintu', submitterId: 'brian.s', receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: null, responsibleSectorName: null, stage: 'AWAITING_INFORMATION', receivedAt: '2026-10-21', forwardedAt: null, createdAt: '2026-10-21', updatedAt: '2026-10-22', version: 1 },
  { id: 'IH-26034', code: 'STU-2026-009', category: 'student', title: 'Reusable Lab Materials Exchange', purpose: 'Match surplus lab materials between departments.', problemAddressed: 'Usable materials are discarded while other labs buy new stock.', registeredBy: 'Joseph Lwanga', submitterId: 'ruth.a', receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: 'S23/1102', programme: 'BSc Chemistry', supervisor: 'Dr. Allan Byaruhanga', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-2', responsibleSectorName: 'Research & Innovation', stage: 'READY_FOR_REVIEW', receivedAt: '2026-10-19', forwardedAt: '2026-10-20', createdAt: '2026-10-19', updatedAt: '2026-10-23', version: 1 },
  { id: 'IH-26035', code: 'STU-2026-010', category: 'student', title: 'Campus Accessibility Mapping', purpose: 'Map step-free routes across campus.', problemAddressed: 'Wheelchair users have no reliable route information.', registeredBy: 'Sarah Kintu', submitterId: 'peter.k', receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: 'S22/0988', programme: 'BSc Geography', supervisor: 'Dr. Fiona Nambi', recommendationLetterStatus: 'verified', responsibleSectorId: 'sec-1', responsibleSectorName: 'Technical Assessment', stage: 'RESUBMITTED', receivedAt: '2026-10-12', forwardedAt: '2026-10-13', createdAt: '2026-10-12', updatedAt: '2026-10-24', version: 3, previousVersionSnapshot: { title: 'Campus Accessibility Mapping', purpose: 'Map step-free routes across campus.', problemAddressed: 'Wheelchair users have no reliable route information.' } },
  { id: 'IH-26036', code: 'GEN-2026-011', category: 'general', title: 'Reusable Harvest Crate Design', purpose: 'Cut post-harvest losses with a stackable crate.', problemAddressed: 'Current crates bruise produce in transit.', registeredBy: 'Joseph Lwanga', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: 'sec-1', responsibleSectorName: 'Technical Assessment', stage: 'CONFIRMED_AS_PROJECT', receivedAt: '2026-10-09', forwardedAt: '2026-10-10', createdAt: '2026-10-09', updatedAt: '2026-10-25', version: 2 },
  { id: 'IH-26037', code: 'SRV-2026-002', category: 'service_request', title: 'Print exhibition display stands', purpose: 'Produce stands for the innovation showcase.', problemAddressed: null, registeredBy: 'Martha Akello', submitterId: 'grace.n', receivingOfficer: 'Martha Akello', assignedReviewerSubject: null, studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, serviceRequested: '3D printing', serviceRequester: 'STUDENT', department: 'CNC & Carpentry', expectedResult: 'Six assembled display stands.', preferredAt: '2026-11-05T09:00:00.000Z', submitterPhone: '+256 700 444555', responsibleSectorId: null, responsibleSectorName: null, stage: 'AWAITING_PAYMENT', receivedAt: '2026-10-22', forwardedAt: '2026-10-22', createdAt: '2026-10-22', updatedAt: '2026-10-26', version: 1 },
  { id: 'IH-26038', code: null, category: 'general', title: 'Peer Tutoring Marketplace', purpose: 'Connect students offering and seeking tutoring.', problemAddressed: 'Tutoring arrangements rely on word of mouth.', registeredBy: 'Sarah Kintu', submitterId: null, receivingOfficer: 'Martha Akello', assignedReviewerSubject: 'Dr. Miriam Nsubuga', studentNumber: null, programme: null, supervisor: null, recommendationLetterStatus: null, responsibleSectorId: 'sec-4', responsibleSectorName: 'Intellectual Property', stage: 'CLOSED', receivedAt: '2026-09-15', forwardedAt: '2026-09-18', createdAt: '2026-09-15', updatedAt: '2026-10-05', version: 2, outcomeDecision: 'Closed', outcomeNote: 'Overlaps with an existing UniPod-run tutoring programme.' },
];

const stageHistoryFor = (submission) => [
  { fromStage: null, toStage: 'SUBMITTED', changedBy: submission.receivingOfficer ?? 'Reception', changedAt: submission.receivedAt ?? submission.createdAt, note: null },
  ...(submission.stage !== 'SUBMITTED' && submission.stage !== 'DRAFT'
    ? [{ fromStage: 'SUBMITTED', toStage: submission.stage, changedBy: submission.registeredBy, changedAt: submission.updatedAt, note: null }]
    : []),
];

// Documents added after creation (via "Add document" / file upload) are kept
// here rather than on the submission record itself, since every submission
// already carries one synthetic seed document from toCaseFile() below.
export const documentsBySubmission = {};

export const missingItemsBySubmission = {
  'IH-26033': [
    {
      id: 'e2000000-0000-4000-8000-000000000001',
      kind: 'INFORMATION',
      label: 'Intended pilot sites',
      note: null,
      reason: 'Reception needs to know where the first trial will take place.',
      dueAt: '2026-12-10T17:00:00.000Z',
      message: 'Name the campus or community locations you plan to include.',
      documentType: null,
      status: 'OPEN',
      requestedBy: 'Martha Akello',
      requestedAt: '2026-12-01T10:00:00.000Z',
      lastRemindedAt: null,
      resolvedBy: null,
      resolvedAt: null,
      resolutionNote: null,
    },
    {
      id: 'e2000000-0000-4000-8000-000000000002',
      kind: 'DOCUMENT',
      label: 'Supporting evidence',
      note: null,
      reason: 'Attach one sample audio note or an accessibility review.',
      dueAt: '2026-12-10T17:00:00.000Z',
      message: 'Upload a sample that demonstrates the proposed format.',
      documentType: 'SUPPORTING_EVIDENCE',
      status: 'OPEN',
      requestedBy: 'Martha Akello',
      requestedAt: '2026-12-01T10:00:00.000Z',
      lastRemindedAt: null,
      resolvedBy: null,
      resolvedAt: null,
      resolutionNote: null,
    },
  ],
};

export const openRefinementRequestsBySubmission = {
  'IH-26029': {
    id: 1,
    briefId: 'IH-26029',
    cycle: 1,
    source: 'COORDINATOR',
    guidanceNote: 'Clarify how the follow-up system will detect missed visits.',
    dueDate: '2026-12-10',
    status: 'OPEN',
    requestedBy: 'Innovation Coordinator',
    requestedAt: '2026-12-01T10:00:00.000Z',
    respondedAt: null,
    requestedChanges: [
      'Explain how a missed visit is identified.',
      'State how a community health worker follows up.',
    ],
  },
};

export const versionHistoryBySubmission = {};

// The submitter-facing progress stepper is coarse (5 milestones) by design —
// not every real stage gets its own slot. A stage with no slot of its own
// resolves to the nearest milestone still ahead of it, same idea as the old
// model's REFINEMENT_REQUESTED -> UNDER_REVIEW fallback.
const STEPPER_STAGES = ['SUBMITTED', 'IN_FACT_FINDING', 'IN_REVIEW', 'CONFIRMED_AS_PROJECT', 'COMPLETED'];
const STEPPER_FALLBACK = {
  AWAITING_INFORMATION: 'SUBMITTED',
  FORWARDED: 'IN_FACT_FINDING',
  READY_FOR_REVIEW: 'IN_REVIEW',
  IMPROVEMENT_REQUESTED: 'IN_REVIEW',
  RESUBMITTED: 'IN_FACT_FINDING',
  AWAITING_PAYMENT: 'CONFIRMED_AS_PROJECT',
  IN_PROGRESS: 'CONFIRMED_AS_PROJECT',
  CLOSED: 'COMPLETED',
};

export function toCaseFile(submission) {
  const sector = sectors.find((candidate) => candidate.id === submission.responsibleSectorId);
  return {
    submission: { ...submission, responsibleSectorWhatsapp: sector?.whatsapp ?? null },
    currentStage: submission.stage,
    reference: submission.code,
    openRequests: (missingItemsBySubmission[submission.id] ?? []).filter((item) => item.status === 'OPEN'),
    openRefinementRequest: openRefinementRequestsBySubmission[submission.id]?.status === 'OPEN'
      ? openRefinementRequestsBySubmission[submission.id]
      : null,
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
    activity: {
      availability: 'AVAILABLE',
      items: stageHistoryFor(submission).map((entry) => ({
        occurredAt: entry.changedAt,
        actor: entry.changedBy,
        action: 'STAGE_CHANGED',
        summary: `Status changed to ${entry.toStage.replaceAll('_', ' ').toLowerCase()}.`,
      })),
    },
    versions: (versionHistoryBySubmission[submission.id] ?? [])
      .filter((version) => version.version < submission.version),
    stepper: STEPPER_STAGES.map((stage, index, stages) => {
      const stageIndex = stages.indexOf(submission.stage);
      const resolvedIndex = stageIndex === -1
        ? stages.indexOf(STEPPER_FALLBACK[submission.stage] ?? submission.stage)
        : stageIndex;
      return {
        stage,
        state: index < resolvedIndex ? 'COMPLETE' : index === resolvedIndex ? 'CURRENT' : 'UPCOMING',
      };
    }),
    outcome: ['COMPLETED', 'CLOSED'].includes(submission.stage)
      ? { status: submission.stage, decision: submission.outcomeDecision ?? 'Approved', note: submission.outcomeNote ?? null, decidedBy: null, decidedAt: null }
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
  // Matches src/lib/case-status.js's COORDINATOR_TRANSITIONS graph, extended
  // with the reception/payment branches that graph doesn't own (it only
  // describes the coordinator's own slice of the pipeline).
  const flow = {
    DRAFT: ['SUBMITTED'],
    SUBMITTED: ['AWAITING_INFORMATION', 'FORWARDED'],
    AWAITING_INFORMATION: ['SUBMITTED'],
    // FORWARDED -> IN_FACT_FINDING is the normal path. FORWARDED -> IN_REVIEW
    // is DepartmentResponsePage's "Accept" (Assignment 5's acceptance
    // criterion: "Decline/send-back return to the coordinator, never
    // straight to the submitter" — send-back targets IN_FACT_FINDING, the
    // closest existing earlier stage; flagged as a mock-side assumption).
    FORWARDED: ['IN_REVIEW', 'IN_FACT_FINDING'],
    IN_FACT_FINDING: ['READY_FOR_REVIEW', 'IMPROVEMENT_REQUESTED'],
    READY_FOR_REVIEW: ['IN_REVIEW'],
    IN_REVIEW: ['CONFIRMED_AS_PROJECT', 'IMPROVEMENT_REQUESTED', 'CLOSED'],
    IMPROVEMENT_REQUESTED: ['RESUBMITTED'],
    RESUBMITTED: ['IN_FACT_FINDING'],
    CONFIRMED_AS_PROJECT: ['AWAITING_PAYMENT', 'IN_PROGRESS'],
    AWAITING_PAYMENT: ['IN_PROGRESS'],
    IN_PROGRESS: ['COMPLETED'],
  };
  return flow[stage] ?? [];
}
