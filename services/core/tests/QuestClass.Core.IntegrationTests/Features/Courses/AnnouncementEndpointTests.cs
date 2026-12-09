using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Courses
{
    public sealed class AnnouncementEndpointTests : CourseTestBase
    {
        public AnnouncementEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Create_ShouldSignWithTheTeachersNameAndListNewestFirst()
        {
            await GivenGroupAsync();

            var first = await CreateAnnouncementAsync(" Witamy ", " Pierwsze zajęcia w środę. ");
            await CreateAnnouncementAsync("Zmiana sali", "Dziś sala 102.");

            (first.Title, first.Body, first.AuthorName).ShouldBe(("Witamy", "Pierwsze zajęcia w środę.", "Jan Kowalski"));
            (await GetCourseAsync(Student)).Announcements.Select(item => item.Title).ShouldBe(["Zmiana sali", "Witamy"]);
        }

        [Fact]
        public async Task Update_ShouldChangeOnlyTheFieldsSent()
        {
            await GivenGroupAsync();
            var announcement = await CreateAnnouncementAsync("Witamy", "Treść");

            var response = await SendAsAsync(
                Teacher, HttpMethod.Patch, $"{CourseUrl}/announcements/{announcement.Id}", new { body = "Nowa treść" });

            var updated = (await response.Content.ReadFromJsonAsync<CourseAnnouncementResponse>())!;
            (updated.Title, updated.Body, updated.AuthorName).ShouldBe(("Witamy", "Nowa treść", "Jan Kowalski"));
            updated.UpdatedAt.ShouldBeGreaterThanOrEqualTo(announcement.UpdatedAt);
        }

        [Fact]
        public async Task Create_WithoutTitleOrText_ShouldReturnValidationProblem()
        {
            await GivenGroupAsync();

            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/announcements", new { title = " ", body = "" });

            var errors = (await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest)).GetProperty("errors");
            errors.EnumerateObject().Select(property => property.Name).ShouldBe(["Title", "Body"], ignoreOrder: true);
        }

        [Fact]
        public async Task AnnouncementOfAnotherCourse_ShouldBeNotFoundThroughTheTeachersOwnCourse()
        {
            await GivenGroupAsync();
            var otherGroup = await AddGroupAsync(Teacher, "Bazy danych");
            var created = await SendAsAsync(
                Teacher, HttpMethod.Post, $"/api/core/groups/{otherGroup.Id}/course/announcements", new { title = "Obce", body = "Treść" });
            var foreign = (await created.Content.ReadFromJsonAsync<CourseAnnouncementResponse>())!;

            var patch = await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/announcements/{foreign.Id}", new { title = "X" });
            var delete = await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/announcements/{foreign.Id}");

            (await patch.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.AnnouncementNotFound");
            (await delete.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.AnnouncementNotFound");
        }

        [Fact]
        public async Task Delete_ShouldRemoveItAndAnswerNotFoundAfterwards()
        {
            await GivenGroupAsync();
            var announcement = await CreateAnnouncementAsync("Witamy", "Treść");

            var response = await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/announcements/{announcement.Id}");
            var again = await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/announcements/{announcement.Id}");

            response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await again.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.AnnouncementNotFound");
            (await GetCourseAsync(Teacher)).Announcements.ShouldBeEmpty();
        }
    }
}
