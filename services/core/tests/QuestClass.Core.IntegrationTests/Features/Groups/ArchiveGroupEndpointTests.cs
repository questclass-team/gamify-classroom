using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Groups.ListMine;
using QuestClass.Core.Features.Groups.Roster;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Groups
{
    public sealed class ArchiveGroupEndpointTests : IntegrationTestBase
    {
        public ArchiveGroupEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Archive_ShouldMoveTheGroupToTheArchivedListAndReturnIt()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher, "Algorytmy");
            await AddGroupAsync(teacher, "Bazy danych");
            var student = await AddUserAsync("kwojcik");
            await AddGroupMemberAsync(group, student);
            var before = DateTimeOffset.UtcNow;

            var response = await ArchiveAsync(teacher, group.Id);

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            var body = (await response.Content.ReadFromJsonAsync<GroupDetailResponse>())!;
            body.Id.ShouldBe(group.Id);
            body.ArchivedAt.ShouldNotBeNull().ShouldBeInRange(before.AddSeconds(-1), DateTimeOffset.UtcNow);
            body.Students.ShouldHaveSingleItem().Id.ShouldBe(student.Id);

            (await ListAsync(teacher, "/api/core/groups")).Select(item => item.Name).ShouldBe(["Bazy danych"]);
            var archived = (await ListAsync(teacher, "/api/core/groups?archived=true")).ShouldHaveSingleItem();
            archived.ShouldBe(new GroupSummaryResponse(group.Id, "Algorytmy", 1, archived.CreatedAt, body.ArchivedAt, Banner: null));
        }

        [Fact]
        public async Task ArchivedGroup_ShouldStayReadableForItsTeacherItsStudentsAndTheGameService()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher, "Algorytmy");
            var student = await AddUserAsync("kwojcik", nickname: "Cichy Lis");
            await AddGroupMemberAsync(group, student);
            var archivedAt = (await (await ArchiveAsync(teacher, group.Id)).Content
                .ReadFromJsonAsync<GroupDetailResponse>())!.ArchivedAt;

            // Game checks ownership with GET /groups/{id} and membership with the roster.
            var detail = await (await SendAsAsync(teacher, HttpMethod.Get, $"/api/core/groups/{group.Id}"))
                .Content.ReadFromJsonAsync<GroupDetailResponse>();
            detail!.ArchivedAt.ShouldBe(archivedAt);
            detail.Students.ShouldHaveSingleItem().Id.ShouldBe(student.Id);

            foreach (var caller in new[] { teacher, student })
            {
                var roster = await SendAsAsync(caller, HttpMethod.Get, $"/api/core/groups/{group.Id}/roster");
                (await roster.Content.ReadFromJsonAsync<List<RosterEntryResponse>>())
                    .ShouldBe([new RosterEntryResponse(student.Id, "Cichy Lis", null)]);
            }

            var myGroups = await (await SendAsAsync(student, HttpMethod.Get, "/api/core/me/groups"))
                .Content.ReadFromJsonAsync<List<MyGroupResponse>>();
            myGroups.ShouldHaveSingleItem().ArchivedAt.ShouldBe(archivedAt);
        }

        [Fact]
        public async Task ArchivedGroup_ShouldRejectAddingAndRemovingStudents()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher, "Algorytmy", DateTimeOffset.UtcNow);
            var member = await AddUserAsync("kwojcik");
            var newcomer = await AddUserAsync("pzielinski");
            await AddGroupMemberAsync(group, member);

            var add = await SendAsAsync(
                teacher, HttpMethod.Post, $"/api/core/groups/{group.Id}/students", new { studentId = newcomer.Id });
            var remove = await SendAsAsync(teacher, HttpMethod.Delete, $"/api/core/groups/{group.Id}/students/{member.Id}");

            (await add.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Groups.Archived");
            (await remove.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Groups.Archived");
            var detail = await (await SendAsAsync(teacher, HttpMethod.Get, $"/api/core/groups/{group.Id}"))
                .Content.ReadFromJsonAsync<GroupDetailResponse>();
            detail!.Students.Select(student => student.Id).ShouldBe([member.Id]);
        }

        [Fact]
        public async Task Archive_Twice_ShouldKeepTheFirstArchiveTime()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher);

            var first = await (await ArchiveAsync(teacher, group.Id)).Content.ReadFromJsonAsync<GroupDetailResponse>();
            var second = await ArchiveAsync(teacher, group.Id);

            second.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await second.Content.ReadFromJsonAsync<GroupDetailResponse>())!.ArchivedAt.ShouldBe(first!.ArchivedAt);
        }

        [Fact]
        public async Task Archive_ShouldReturnTheGroupDetailShapeWithArchivedAt()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher);

            var response = await ArchiveAsync(teacher, group.Id);

            // frontend/src/api/types.ts: GroupDetail { id, name, createdAt, students } plus archivedAt (FR-06)
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            body.EnumerateObject().Select(property => property.Name)
                .ShouldBe(["id", "name", "createdAt", "archivedAt", "students"]);
        }

        [Fact]
        public async Task Archive_AnotherTeachersGroup_ShouldReturnNotFoundAndLeaveItActive()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            var foreignGroup = await AddGroupAsync(otherTeacher, "Cudza grupa");

            var response = await ArchiveAsync(teacher, foreignGroup.Id);

            (await response.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Groups.NotFound");
            (await ListAsync(otherTeacher, "/api/core/groups")).ShouldHaveSingleItem().ArchivedAt.ShouldBeNull();
        }

        [Theory]
        [InlineData(Role.Student)]
        [InlineData(Role.Admin)]
        public async Task Archive_WhenCallerIsNotATeacher_ShouldReturnForbiddenProblem(Role role)
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher);
            var caller = await AddUserAsync("someone", role);

            var response = await ArchiveAsync(caller, group.Id);

            await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden);
            (await ListAsync(teacher, "/api/core/groups")).ShouldHaveSingleItem();
        }

        [Fact]
        public async Task Archive_WithoutToken_ShouldReturnUnauthorizedProblem()
        {
            var response = await Client.PostAsync($"/api/core/groups/{Guid.CreateVersion7()}/archive", content: null);

            await response.ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }

        [Fact]
        public async Task List_WithInvalidArchivedValue_ShouldReturnValidationProblem()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);

            var response = await SendAsAsync(teacher, HttpMethod.Get, "/api/core/groups?archived=maybe");

            await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
        }

        private Task<HttpResponseMessage> ArchiveAsync(User caller, Guid groupId)
        {
            return SendAsAsync(caller, HttpMethod.Post, $"/api/core/groups/{groupId}/archive");
        }

        private async Task<List<GroupSummaryResponse>> ListAsync(User teacher, string url)
        {
            var response = await SendAsAsync(teacher, HttpMethod.Get, url);
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<List<GroupSummaryResponse>>())!;
        }
    }
}
