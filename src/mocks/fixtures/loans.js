export const initialEquipmentLoans = [
  {
    id: 'LOAN-000001', equipmentId: 'eq-1', equipmentName: 'Canon EOS R6 Mirrorless Camera', quantity: 1,
    borrowerName: 'Kato Ivan', borrowerType: 'Student', borrowerContact: '0772123456',
    dateOut: '2026-12-20', dateBack: '2027-01-05', outgoingCondition: 'Good', incomingCondition: null,
    status: 'PENDING_APPROVAL', managerApproval: null, createdAt: '2026-12-19T09:00:00Z',
  },
  {
    id: 'LOAN-000002', equipmentId: 'eq-2', equipmentName: 'Rode Wireless GO II Lavalier Mic Set', quantity: 1,
    borrowerName: 'Nakato Joan', borrowerType: 'Multimedia staff', borrowerContact: 'joan@mak.ac.ug',
    dateOut: '2026-11-20', dateBack: '2026-11-30', outgoingCondition: 'Good', incomingCondition: null,
    status: 'OVERDUE', managerApproval: { by: 'coordinator@unipod.test' }, createdAt: '2026-11-19T09:00:00Z',
  },
  {
    id: 'LOAN-000003', equipmentId: 'eq-1', equipmentName: 'Canon EOS R6 Mirrorless Camera', quantity: 1,
    borrowerName: 'Okello Peter', borrowerType: 'Student', borrowerContact: '0701000000',
    dateOut: '2026-10-01', dateBack: '2026-10-08', outgoingCondition: 'Good', incomingCondition: 'Working',
    status: 'RETURNED', managerApproval: { by: 'coordinator@unipod.test' }, createdAt: '2026-09-30T09:00:00Z',
  },
];
