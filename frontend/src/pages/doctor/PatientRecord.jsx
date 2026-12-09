import PatientRecordView from '../../components/common/PatientRecordView';

export default function PatientRecord() {
  return (
    <PatientRecordView
      basePath="/doctor"
      backPath="/doctor/patients"
      backLabel="Back to My Patients"
      showNewConsultation={true}
      showQrBindings={false}
    />
  );
}
