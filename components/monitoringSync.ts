export const syncSchoolMonitoringWithDRs = () => {
  try {
    const drLocal = localStorage.getItem('aralinks_delivery_receipts');
    const smLocal = localStorage.getItem('aralinks_school_monitoring');
    if (!drLocal || !smLocal) return;

    const receipts = JSON.parse(drLocal) as any[];
    let monitoringRecords = JSON.parse(smLocal) as any[];
    if (monitoringRecords.length === 0) return;

    let hasChanges = false;
    monitoringRecords = monitoringRecords.map(record => {
      const schoolName = record.school_name;
      if (!schoolName) return record;

      const schoolReceipts = receipts.filter(r => 
        r.schoolName && r.schoolName.trim().toLowerCase() === schoolName.trim().toLowerCase()
      );

      if (schoolReceipts.length === 0) return record;

      let inTransitDate = '';
      let deliveredDate = '';
      let highestStatus = record.status; // Start with current status

      const transitDRs = schoolReceipts.filter(r => r.status === 'In Transit' || r.status === 'Partially Delivered');
      if (transitDRs.length > 0) {
        highestStatus = Math.max(highestStatus, 6);
        const latestTransit = transitDRs.reduce((latest, r) => {
          const curDate = r.inTransitDate || r.date || '';
          return (!latest || curDate > latest) ? curDate : latest;
        }, '');
        if (latestTransit) inTransitDate = latestTransit;
      }

      const deliveredDRs = schoolReceipts.filter(r => r.status === 'Delivered');
      if (deliveredDRs.length > 0) {
        highestStatus = Math.max(highestStatus, 7);
        const latestDelivered = deliveredDRs.reduce((latest, r) => {
          const curDate = r.deliveredDate || r.date || '';
          return (!latest || curDate > latest) ? curDate : latest;
        }, '');
        if (latestDelivered) deliveredDate = latestDelivered;
      }

      const updatedDates = { ...record.status_dates };
      let recordChanged = false;
      let targetDeploymentDate = record.target_deployment_date;

      const latestTargetDR = schoolReceipts
        .filter(r => r.targetDeliveryDate)
        .reduce((latest, r) => (!latest || r.date > latest.date) ? r : latest, null as any);

      if (latestTargetDR && latestTargetDR.targetDeliveryDate && record.target_deployment_date !== latestTargetDR.targetDeliveryDate) {
        targetDeploymentDate = latestTargetDR.targetDeliveryDate;
        recordChanged = true;
      }

      if (highestStatus >= 6 && inTransitDate && updatedDates[6] !== inTransitDate) {
        updatedDates[6] = inTransitDate;
        recordChanged = true;
      }
      if (highestStatus >= 7 && deliveredDate && updatedDates[7] !== deliveredDate) {
        updatedDates[7] = deliveredDate;
        recordChanged = true;
      }
      if (highestStatus !== record.status) {
        recordChanged = true;
        if (highestStatus >= 6 && !updatedDates[6]) {
          updatedDates[6] = inTransitDate || new Date().toISOString().split('T')[0];
        }
        if (highestStatus >= 7 && !updatedDates[7]) {
          updatedDates[7] = deliveredDate || new Date().toISOString().split('T')[0];
        }
      }

      if (recordChanged) {
        hasChanges = true;
        return {
          ...record,
          target_deployment_date: targetDeploymentDate,
          status: highestStatus,
          status_dates: updatedDates
        };
      }
      return record;
    });

    if (hasChanges) {
      localStorage.setItem('aralinks_school_monitoring', JSON.stringify(monitoringRecords));
    }
  } catch (err) {
    console.warn('Error during auto-sync of monitoring data:', err);
  }
};
