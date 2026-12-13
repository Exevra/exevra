These event-based Open Test Reporting fixtures come from local runs of Jackson's
`AvroIgnoreTest` at revision `153a4334c5092d692ac6f9af2ab7b3e043833ef4`
([PR #811](https://github.com/FasterXML/jackson-dataformats-binary/pull/811)).
The baseline has all eight combinations. For the second run, we deliberately
removed the first combination from `InteropTestBase.getParameters()`: it is a
controlled experiment, not a reproduction of the historical discovery bug.
Infrastructure, timestamps and unrelated events were removed; JUnit event
metadata and result statuses remain. Maven Surefire 3.6.0, JUnit Platform
Reporting 1.14.3 and Java 21 generated the original reports.
