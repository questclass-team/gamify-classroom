using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Groups
{
    public sealed class RenameGroupEndpointTests : IntegrationTestBase
    {
        public RenameGroupEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Rename_ShouldSaveTheTrimmedNameAndReturnTheGroup()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher, "Algorytmy");
            var student = await AddUserAsync("kwojcik");
            await AddGroupMemberAsync(group, student);

            var response = await RenameAsync(teacher, group.Id, new { name = "  Algorytmy – grupa 2 (zima) " });

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            var body = (await response.Content.ReadFromJsonAsync<GroupDetailResponse>())!;
            body.Id.ShouldBe(group.Id);
            body.Name.ShouldBe("Algorytmy – grupa 2 (zima)");
            body.ArchivedAt.ShouldBeNull();
            body.Students.ShouldHaveSingleItem().Id.ShouldBe(student.Id);
            (await NameAsync(teacher, group.Id)).ShouldBe("Algorytmy – grupa 2 (zima)");
        }

        [Theory]
        [InlineData("")]
        [InlineData("   ")]
        public async Task Rename_WithBlankName_ShouldReturnValidationProblemAndKeepTheName(string name)
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher, "Algorytmy");

            var response = await RenameAsync(teacher, group.Id, new { name });

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").GetProperty("Name")[0].GetString().ShouldBe("Group name is required.");
            (await NameAsync(teacher, group.Id)).ShouldBe("Algorytmy");
        }

        [Fact]
        public async Task Rename_WithTooLongNameOrWithoutNameField_ShouldReturnValidationProblem()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher, "Algorytmy");

            await (await RenameAsync(teacher, group.Id, new { name = new string('a', 101) }))
                .ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            await (await RenameAsync(teacher, group.Id, new { })).ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            (await NameAsync(teacher, group.Id)).ShouldBe("Algorytmy");
        }

        [Fact]
        public async Task Rename_AnotherTeachersGroup_ShouldReturnNotFoundAndKeepTheName()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            var foreignGroup = await AddGroupAsync(otherTeacher, "Cudza grupa");

            var response = await RenameAsync(teacher, foreignGroup.Id, new { name = "Przejęta" });

            (await response.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Groups.NotFound");
            (await NameAsync(otherTeacher, foreignGroup.Id)).ShouldBe("Cudza grupa");
        }

        [Fact]
        public async Task Rename_ArchivedGroup_ShouldReturnConflictWithTheReasonAndKeepTheName()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher, "Algorytmy 2026", DateTimeOffset.UtcNow);

            var response = await RenameAsync(teacher, group.Id, new { name = "Nowa nazwa" });

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.Conflict);
            problem.Title().ShouldBe("Groups.Archived");
            problem.GetProperty("detail").GetString()
                .ShouldBe("The group is archived: its name and students can no longer be changed.");
            (await NameAsync(teacher, group.Id)).ShouldBe("Algorytmy 2026");
        }

        [Theory]
        [InlineData(Role.Student)]
        [InlineData(Role.Admin)]
        public async Task Rename_WhenCallerIsNotATeacher_ShouldReturnForbiddenProblem(Role role)
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher, "Algorytmy");
            var caller = await AddUserAsync("someone", role);

            var response = await RenameAsync(caller, group.Id, new { name = "Nowa nazwa" });

            await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden);
            (await NameAsync(teacher, group.Id)).ShouldBe("Algorytmy");
        }

        [Fact]
        public async Task Rename_WithoutToken_ShouldReturnUnauthorizedProblem()
        {
            var response = await Client.PatchAsJsonAsync($"/api/core/groups/{Guid.CreateVersion7()}", new { name = "Grupa" });

            await response.ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }

        private Task<HttpResponseMessage> RenameAsync(User caller, Guid groupId, object body)
        {
            return SendAsAsync(caller, HttpMethod.Patch, $"/api/core/groups/{groupId}", body);
        }

        private async Task<string> NameAsync(User teacher, Guid groupId)
        {
            var detail = await (await SendAsAsync(teacher, HttpMethod.Get, $"/api/core/groups/{groupId}"))
                .Content.ReadFromJsonAsync<GroupDetailResponse>();

            return detail!.Name;
        }
    }
}
