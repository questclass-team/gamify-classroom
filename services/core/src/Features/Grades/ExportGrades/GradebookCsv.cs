using QuestClass.Core.Common.Csv;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Grades.Shared;

namespace QuestClass.Core.Features.Grades.ExportGrades
{
    /// <summary>
    /// The gradebook as a CSV file with the totals the page shows: only activities students can see, each section
    /// followed by its sum, then the total and the percentage. The same rules as <c>gradesRules.ts</c> in the frontend.
    /// </summary>
    public static class GradebookCsv
    {
        public const string Pending = "do oceny";
        public const string Missing = "brak";

        public static byte[] Build(GradebookResponse gradebook)
        {
            var sections = gradebook.Sections
                .Select(section => section with { Items = section.Items.Where(item => !item.Hidden).ToList() })
                .Where(section => section.Items.Count > 0)
                .ToList();
            var courseMax = sections.Sum(MaxOf);

            var csv = new CsvBuilder();
            csv.AddRow(
            [
                "Student",
                "Login",
                .. sections.SelectMany(section => (IEnumerable<CsvCell>)
                [
                    .. section.Items.Select(item => (CsvCell)WithMax(item.Title, item.MaxPoints)),
                    WithMax($"Suma: {section.Title}", MaxOf(section))
                ]),
                WithMax("Razem", courseMax),
                "Procent"
            ]);

            foreach (var student in gradebook.Students)
            {
                var entries = student.Entries.ToDictionary(entry => entry.ActivityId);
                var total = sections.Sum(section => EarnedIn(section, entries));

                csv.AddRow(
                [
                    student.DisplayName,
                    student.Login,
                    .. sections.SelectMany(section => (IEnumerable<CsvCell>)
                    [
                        .. section.Items.Select(item => CellOf(entries[item.ActivityId])),
                        EarnedIn(section, entries)
                    ]),
                    total,
                    courseMax > 0 ? PercentOf(total, courseMax) : CsvCell.Empty
                ]);
            }

            return csv.ToBytes();
        }

        /// <summary>One decimal, a half rounds up.</summary>
        private static decimal PercentOf(decimal earned, decimal max)
        {
            return Math.Round(earned / max * 100, 1, MidpointRounding.AwayFromZero);
        }

        private static CsvCell CellOf(GradeEntryResponse entry)
        {
            return entry.Status switch
            {
                SubmissionStatuses.Graded => entry.Points ?? 0,
                SubmissionStatuses.Submitted or SubmissionStatuses.Late => Pending,
                _ => entry.Missing ? Missing : CsvCell.Empty
            };
        }

        private static decimal EarnedIn(
            GradeSectionResponse section,
            IReadOnlyDictionary<Guid, GradeEntryResponse> entries)
        {
            return section.Items.Sum(item => entries[item.ActivityId].Points ?? 0);
        }

        private static decimal MaxOf(GradeSectionResponse section)
        {
            return section.Items.Sum(item => item.MaxPoints);
        }

        private static string WithMax(string title, decimal max)
        {
            return $"{title} (max {((CsvCell)max).Value})";
        }
    }
}
