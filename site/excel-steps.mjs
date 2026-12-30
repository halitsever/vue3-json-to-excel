/** How each Excel opens a JSON file, from Microsoft's support pages read on 30 December 2026. */
export const EXCELS = [
  {
    id: 'windows',
    label: 'Windows: 365, 2024, 2021, 2019',
    title: 'Import it with Get Data',
    steps: [
      'Open a blank workbook and choose Data › Get Data › From File › From JSON.',
      'Pick the file and click Open or Import. The Power Query Editor opens.',
      'If you see a table, go to the last step. If you see a List, click To Table, then the two arrows in the column header, and tick the fields you want.',
      'Click Home › Close & Load.',
    ],
  },
  {
    id: 'mac',
    label: 'Mac: Microsoft 365',
    title: 'Import it with Get Data (Power Query)',
    steps: [
      'Choose Data › Get Data (Power Query).',
      'Select JSON, click Browse, pick the file and click Get Data, then Next.',
      'Shape the table in the editor and click Close & Load.',
    ],
    note: 'Needs Excel for Mac 16.69 or later and a Microsoft 365 subscription.',
  },
  {
    id: '2016',
    label: 'Excel 2016 or older',
    title: 'There is no From JSON here',
    steps: ['Convert the file to .xlsx with the JSON to Excel converter.', 'Open the new file in Excel.'],
    note: 'Microsoft’s list of data sources leaves JSON empty for Excel 2016 and ticks it from 2019 on.',
    convert: true,
  },
  {
    id: 'web',
    label: 'Excel in the browser',
    title: 'Only from SharePoint or OneDrive for work',
    steps: ['Excel for the web reads JSON files that are stored in SharePoint or in OneDrive for work or school.', 'For any other file, convert it to .xlsx first and upload that.'],
    convert: true,
  },
  {
    id: 'phone',
    label: 'Excel on a phone or tablet',
    title: 'Convert it first',
    steps: ['Excel for Android and iOS has no Power Query, so it can’t import JSON.', 'Convert the file to .xlsx in the browser and open that in Excel.'],
    convert: true,
  },
];
