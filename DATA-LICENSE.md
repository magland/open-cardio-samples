# Data license and attribution

All data under `records/` and `index.json` are derived from open-access PhysioNet databases. Each source database is distributed under the **Open Data Commons Attribution License v1.0 (ODC-By 1.0)**, <https://opendatacommons.org/licenses/by/1-0/>. The derived files here are redistributed under the same license.

Changes from the originals: segments were extracted, data were converted to CSV and int16 formats, CEBSDB signals were low-pass filtered and decimated from 5 kHz to 500 Hz, and beat times were added for records without usable reference annotations. Each record's `meta.json` documents what was done.

When you use these data, please cite the sources below for the records you use.

## CEBSDB: Combined measurement of ECG, Breathing and Seismocardiograms (records `cebs-*`)

- Source: <https://physionet.org/content/cebsdb/1.0.0/>, DOI [10.13026/C2KW23](https://doi.org/10.13026/C2KW23)
- García-González, M. A., Argelagós-Palau, A., Fernández-Chimeno, M., & Ramos-Castro, J. (2013). A comparison of heartbeat detectors for the seismocardiogram. *Computing in Cardiology 2013*, 40, 461–464.

## Fantasia Database (records `fantasia-*`)

- Source: <https://physionet.org/content/fantasia/1.0.0/>, DOI [10.13026/C2RG61](https://doi.org/10.13026/C2RG61)
- Iyengar, N., Peng, C.-K., Morin, R., Goldberger, A. L., & Lipsitz, L. A. (1996). Age-related alterations in the fractal scaling of cardiac interbeat interval dynamics. *American Journal of Physiology*, 271(4), R1078–R1084.

## PTB Diagnostic ECG Database (records `ptb-*`)

- Source: <https://physionet.org/content/ptbdb/1.0.0/>, DOI [10.13026/C28C71](https://doi.org/10.13026/C28C71)
- Bousseljot, R., Kreiseler, D., & Schnabel, A. (1995). Nutzung der EKG-Signaldatenbank CARDIODAT der PTB über das Internet. *Biomedizinische Technik*, 40(S1), 317.

## PhysioNet

- Goldberger, A., Amaral, L., Glass, L., Hausdorff, J., Ivanov, P. C., Mark, R., Mietus, J. E., Moody, G. B., Peng, C. K., & Stanley, H. E. (2000). PhysioBank, PhysioToolkit, and PhysioNet: Components of a new research resource for complex physiologic signals. *Circulation*, 101(23), e215–e220. <https://doi.org/10.1161/01.CIR.101.23.e215>

Check each database page for the citation PhysioNet currently recommends.
