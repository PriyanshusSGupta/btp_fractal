const fmt = (y, m, d) => `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`

export const VALIDATION_PRESETS = [
  {
    id: 'nepal_2015',
    label: '2015 Nepal Gorkha M7.8',
    mainshockDate: '2015-04-25',
    catalog: {
      minlat: '26', maxlat: '30', minlon: '80', maxlon: '88',
      starttime: fmt(2010, 4, 25),
      endtime:   fmt(2015, 4, 24),
      minmagnitude: '2.5',
    },
    timeseries: { window_days: 90, step_days: 30, mainshock_magnitude: 5.0, min_events: 5 },
    literature:
      'Bhattacharya et al. (2017) reported a significant decrease in b-value ' +
      '(b ~0.6-0.7) and an increase in fractal dimension D2 (> 1.6) in the ' +
      'Himalayan seismic belt in the 6-12 months preceding the Gorkha mainshock, ' +
      'interpreted as stress accumulation on the Main Himalayan Thrust. ' +
      'Panda et al. (2018) confirmed anomalous b-value drop ~3 months before the event.',
  },
  {
    id: 'bhuj_2001',
    label: '2001 Bhuj M7.6',
    mainshockDate: '2001-01-26',
    catalog: {
      minlat: '21', maxlat: '25', minlon: '68', maxlon: '73',
      starttime: fmt(1996, 1, 26),
      endtime:   fmt(2001, 1, 25),
      minmagnitude: '2.5',
    },
    timeseries: { window_days: 90, step_days: 30, mainshock_magnitude: 5.0, min_events: 5 },
    literature:
      'Kayal et al. (2002) and Roy & Mondal (2012) documented a sustained ' +
      'low b-value (b ~0.5-0.65) in the Kutch rift zone throughout the 1990s, ' +
      'reflecting high differential stress in the intraplate setting. ' +
      'Fractal dimension D2 was reported near 1.3-1.5, indicating clustered ' +
      'seismicity consistent with a locked fault segment. The Bhuj earthquake ' +
      'is considered a classic case of precursory b-value anomaly in a stable continental region.',
  },
  {
    id: 'kashmir_2005',
    label: '2005 Kashmir M7.6',
    mainshockDate: '2005-10-08',
    catalog: {
      minlat: '33', maxlat: '37', minlon: '72', maxlon: '76',
      starttime: fmt(2000, 10, 8),
      endtime:   fmt(2005, 10, 7),
      minmagnitude: '2.5',
    },
    timeseries: { window_days: 90, step_days: 30, mainshock_magnitude: 5.0, min_events: 5 },
    literature:
      'Mukhopadhyay et al. (2010) analysed seismicity in the NW Himalaya ' +
      'and found b-values in the range 0.7-0.9 for the Kashmir seismic zone, ' +
      'with a notable decrease to ~0.65 in the 12 months before the 2005 event. ' +
      'D2 values of 1.4-1.7 were reported, with a transient drop below 1.4 ' +
      'interpreted as spatial clustering of foreshock activity along the Balakot-Bagh fault.',
  },
  {
    id: 'turkey_2023',
    label: '2023 Turkey-Syria M7.8',
    mainshockDate: '2023-02-06',
    catalog: {
      minlat: '36', maxlat: '39', minlon: '36', maxlon: '40',
      starttime: fmt(2018, 2, 6),
      endtime:   fmt(2023, 2, 5),
      minmagnitude: '2.5',
    },
    timeseries: { window_days: 90, step_days: 30, mainshock_magnitude: 5.0, min_events: 5 },
    literature:
      'Guvercin et al. (2022) identified seismic quiescence and anomalous ' +
      'b-value variations (b dropping to ~0.7) along the East Anatolian Fault ' +
      'in the years preceding the 2023 Kahramanmaras sequence. Post-event analyses ' +
      '(AFAD, 2023; Melgar et al., 2023) confirmed that the fault segment had been ' +
      'locked for decades with low background seismicity, consistent with stress loading. ' +
      'D2 anomalies were not widely published pre-event but retrospective studies ' +
      'suggest spatial clustering in the 6 months prior.',
  },
]
