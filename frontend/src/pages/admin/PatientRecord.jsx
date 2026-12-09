import PatientRecordView from '../../components/common/PatientRecordView';

export default function PatientRecord() {
  return (
    <PatientRecordView
      basePath="/admin"
      backPath="/admin/patients"
      backLabel="Back to Patients"
      showNewConsultation={false}
      showQrBindings={true}
    />
  );
}
