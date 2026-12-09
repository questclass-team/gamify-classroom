using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Courses
{
    public sealed class SectionEndpointTests : CourseTestBase
    {
        public SectionEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Create_ShouldAddTrimmedSectionsAtTheEnd()
        {
            await GivenGroupAsync();

            var first = await CreateSectionAsync("  Tydzień 1  ", " Wstęp ");
            await CreateSectionAsync("Tydzień 2");

            (first.Title, first.Summary).ShouldBe(("Tydzień 1", "Wstęp"));
            first.Activities.ShouldBeEmpty();
            (await GetCourseAsync(Student)).Sections.Select(section => section.Title).ShouldBe(["Tydzień 1", "Tydzień 2"]);
        }

        [Theory]
        [InlineData("")]
        [InlineData("   ")]
        public async Task Create_WithoutTitle_ShouldReturnValidationProblem(string title)
        {
            await GivenGroupAsync();

            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/sections", new { title });

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").GetProperty("Title")[0].GetString().ShouldBe("The section title is required.");
        }

        [Fact]
        public async Task Update_ShouldChangeOnlyTheFieldsSentAndReturnTheActivities()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1", "Wstęp");
            await CreatePageAsync(section.Id, "Ukryta strona", hidden: true);

            var response = await SendAsAsync(
                Teacher, HttpMethod.Patch, $"{CourseUrl}/sections/{section.Id}", new { title = "Tydzień pierwszy" });

            var updated = (await response.Content.ReadFromJsonAsync<CourseSectionResponse>())!;
            (updated.Title, updated.Summary).ShouldBe(("Tydzień pierwszy", "Wstęp"));
            updated.Activities.ShouldHaveSingleItem().Hidden.ShouldBeTrue();
        }

        [Fact]
        public async Task Delete_ShouldRemoveTheSectionWithItsActivities()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Do usunięcia");
            var other = await CreateSectionAsync("Zostaje");
            await CreatePageAsync(section.Id, "Strona");
            await CreatePageAsync(other.Id, "Inna strona");

            var response = await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/sections/{section.Id}");

            response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
            var remaining = (await GetCourseAsync(Teacher)).Sections.ShouldHaveSingleItem();
            remaining.Id.ShouldBe(other.Id);
            remaining.Activities.ShouldHaveSingleItem().Title.ShouldBe("Inna strona");
        }

        [Fact]
        public async Task Reorder_WithEveryIdOnce_ShouldSaveTheNewOrder()
        {
            await GivenGroupAsync();
            var first = await CreateSectionAsync("A");
            var second = await CreateSectionAsync("B");
            var third = await CreateSectionAsync("C");

            var response = await SendAsAsync(
                Teacher, HttpMethod.Put, $"{CourseUrl}/sections/order", new { sectionIds = new[] { third.Id, first.Id, second.Id } });

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await response.Content.ReadFromJsonAsync<List<CourseSectionResponse>>())!
                .Select(section => section.Title).ShouldBe(["C", "A", "B"]);
            (await GetCourseAsync(Student)).Sections.Select(section => section.Title).ShouldBe(["C", "A", "B"]);
        }

        [Fact]
        public async Task Reorder_WithMissingDuplicateOrForeignIds_ShouldReturnValidationProblemAndKeepTheOrder()
        {
            await GivenGroupAsync();
            var first = await CreateSectionAsync("A");
            var second = await CreateSectionAsync("B");
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            var foreignGroup = await AddGroupAsync(otherTeacher);
            var foreignSection = await SendAsAsync(
                otherTeacher, HttpMethod.Post, $"/api/core/groups/{foreignGroup.Id}/course/sections", new { title = "Obca" });
            var foreignId = (await foreignSection.Content.ReadFromJsonAsync<CourseSectionResponse>())!.Id;

            foreach (var ids in new[] { new[] { first.Id }, [first.Id, first.Id], [first.Id, foreignId], [second.Id, first.Id, foreignId] })
            {
                var response = await SendAsAsync(Teacher, HttpMethod.Put, $"{CourseUrl}/sections/order", new { sectionIds = ids });

                var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
                problem.GetProperty("errors").GetProperty("SectionIds")[0].GetString()
                    .ShouldBe("Send every section id of the course once.");
            }

            (await GetCourseAsync(Teacher)).Sections.Select(section => section.Title).ShouldBe(["A", "B"]);
        }

        [Fact]
        public async Task SectionOfAnotherCourse_ShouldBeNotFound()
        {
            await GivenGroupAsync();
            var otherGroup = await AddGroupAsync(Teacher, "Bazy danych");
            var foreign = await SendAsAsync(
                Teacher, HttpMethod.Post, $"/api/core/groups/{otherGroup.Id}/course/sections", new { title = "Inny kurs" });
            var foreignId = (await foreign.Content.ReadFromJsonAsync<CourseSectionResponse>())!.Id;

            var patch = await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/sections/{foreignId}", new { title = "X" });
            var delete = await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/sections/{foreignId}");

            (await patch.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.SectionNotFound");
            (await delete.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.SectionNotFound");
        }
    }
}
