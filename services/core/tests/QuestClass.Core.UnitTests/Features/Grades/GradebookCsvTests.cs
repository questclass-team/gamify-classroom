using System.Text;
using QuestClass.Core.Features.Grades.ExportGrades;
using QuestClass.Core.Features.Grades.Shared;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Grades
{
    public sealed class GradebookCsvTests
    {
        [Fact]
        public void Build_ShouldSumEachSectionAndTheCourseWithoutHiddenActivities()
        {
            var essay = Item("Raport; część 1", 10);
            var quiz = Item("Test", 4.5m);
            var secret = Item("Ukryte", 100, hidden: true);
            var project = Item("Projekt", 20);
            var bonus = Item("Bonus", 5);
            var gradebook = new GradebookResponse(
                Guid.Empty,
                "Algorytmy",
                [
                    Section("Tydzień 1", essay, quiz, secret),
                    Section("Szkice", Item("Szkic", 3, hidden: true)),
                    Section("Tydzień 2", project, bonus)
                ],
                [
                    Student("Ewa Nowak", "enowak",
                        Entry(essay, "graded", 7), Entry(quiz, "graded", 2.25m), Entry(secret, "graded", 100),
                        Entry(project, "late"), Entry(bonus, "none", missing: true)),
                    Student("=1+1", "zly",
                        Entry(essay, "submitted"), Entry(quiz, "none"), Entry(secret, "none"),
                        Entry(project, "none"), Entry(bonus, "none"))
                ]);

            Text(gradebook).ShouldBe(
                "Student;Login;\"Raport; część 1 (max 10)\";Test (max 4,5);Suma: Tydzień 1 (max 14,5);" +
                "Projekt (max 20);Bonus (max 5);Suma: Tydzień 2 (max 25);Razem (max 39,5);Procent\r\n" +
                "Ewa Nowak;enowak;7;2,25;9,25;do oceny;brak;0;9,25;23,4\r\n" +
                "'=1+1;zly;do oceny;;0;;;0;0;0\r\n");
        }

        [Fact]
        public void Build_WhenNothingIsGraded_ShouldLeaveThePercentageEmpty()
        {
            var gradebook = new GradebookResponse(Guid.Empty, "Algorytmy", [], [Student("Ewa Nowak", "enowak")]);

            Text(gradebook).ShouldBe("Student;Login;Razem (max 0);Procent\r\nEwa Nowak;enowak;0;\r\n");
        }

        private static string Text(GradebookResponse gradebook)
        {
            var bytes = GradebookCsv.Build(gradebook);
            bytes[..3].ShouldBe(new byte[] { 0xEF, 0xBB, 0xBF });

            return Encoding.UTF8.GetString(bytes[3..]);
        }

        private static GradeSectionResponse Section(string title, params GradeItemResponse[] items)
        {
            return new GradeSectionResponse(Guid.CreateVersion7(), title, items);
        }

        private static GradeItemResponse Item(string title, decimal max, bool hidden = false)
        {
            return new GradeItemResponse(Guid.CreateVersion7(), "assignment", title, max, null, hidden);
        }

        private static StudentGradesResponse Student(string name, string login, params GradeEntryResponse[] entries)
        {
            return new StudentGradesResponse(Guid.CreateVersion7(), name, login, entries);
        }

        private static GradeEntryResponse Entry(
            GradeItemResponse item,
            string status,
            decimal? points = null,
            bool missing = false)
        {
            return new GradeEntryResponse(item.ActivityId, status, points, missing, false, null, null, null, "", null);
        }
    }
}
