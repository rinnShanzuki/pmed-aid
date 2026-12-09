import PatientRecordView from '../../components/common/PatientRecordView';

export default function PatientRecord() {
  return (
    <PatientRecordView
      basePath="/info-desk"
      backPath="/info-desk/registration"
      backLabel="Back to Patient Records"
      showNewConsultation={false}
      showQrBindings={true}
    />
  );
}
