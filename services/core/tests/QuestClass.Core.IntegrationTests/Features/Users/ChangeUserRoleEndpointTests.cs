using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.JsonWebTokens;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Users.ChangeRole;
using QuestClass.Core.IntegrationTests.Infrastructure;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Users
{
    public sealed class ChangeUserRoleEndpointTests : IntegrationTestBase
    {
        public ChangeUserRoleEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Grant_ToAStudentInNoActiveGroup_ShouldMakeThemATeacherWhoCanCreateGroups()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var student = await AddUserAsync("kwojcik", firstName: "Katarzyna", lastName: "Wójcik");

            var response = await ChangeRoleAsync(admin, "kwojcik", "teacher");

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await response.Content.ReadFromJsonAsync<UserAccountResponse>())
                .ShouldBe(new UserAccountResponse(student.Id, "kwojcik", "Katarzyna Wójcik", "teacher"));
            var teacher = await StoredUserAsync(student.Id);
            teacher.Role.ShouldBe(Role.Teacher);
            (await SendAsAsync(teacher, HttpMethod.Post, "/api/core/groups", new { name = "Moja pierwsza grupa" }))
                .StatusCode.ShouldBe(HttpStatusCode.Created);
        }

        [Fact]
        public async Task Grant_ShouldReturnTheCurrentUserShape()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            await AddUserAsync("kwojcik");

            var response = await ChangeRoleAsync(admin, "kwojcik", "teacher");

            // frontend/src/api/types.ts: CurrentUser { id, login, displayName, role }
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            body.EnumerateObject().Select(property => property.Name).ShouldBe(["id", "login", "displayName", "role"]);
        }

        [Fact]
        public async Task Revoke_FromATeacherWithActiveGroups_ShouldBeRefusedUntilTheyAreArchived()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("jkowalski", Role.Teacher);
            var algorithms = await AddGroupAsync(teacher, "Algorytmy");
            var databases = await AddGroupAsync(teacher, "Bazy danych");
            await AddGroupAsync(teacher, "Archiwum 2025", DateTimeOffset.UtcNow);

            var refused = await ChangeRoleAsync(admin, "jkowalski", "student");

            var problem = await refused.ShouldBeProblemAsync(HttpStatusCode.Conflict);
            problem.Title().ShouldBe("Users.TeacherHasActiveGroups");
            problem.GetProperty("detail").GetString()
                .ShouldBe("The teacher still has 2 active group(s). Archive them before taking the teacher role away.");
            (await StoredUserAsync(teacher.Id)).Role.ShouldBe(Role.Teacher);

            foreach (var group in new[] { algorithms, databases })
            {
                (await SendAsAsync(teacher, HttpMethod.Post, $"/api/core/groups/{group.Id}/archive"))
                    .StatusCode.ShouldBe(HttpStatusCode.OK);
            }

            var revoked = await ChangeRoleAsync(admin, "jkowalski", "student");

            revoked.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await revoked.Content.ReadFromJsonAsync<UserAccountResponse>())!.Role.ShouldBe("student");
            (await StoredUserAsync(teacher.Id)).Role.ShouldBe(Role.Student);
        }

        [Fact]
        public async Task Revoke_ShouldStopTheOldTeacherTokenFromCreatingGroups()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("jkowalski", Role.Teacher);
            var oldTeacherToken = IssueTokenFor(teacher);
            (await ChangeRoleAsync(admin, "jkowalski", "student")).StatusCode.ShouldBe(HttpStatusCode.OK);

            // The access token still says teacher for up to 15 minutes; core reads the role from the database.
            var request = new HttpRequestMessage(HttpMethod.Post, "/api/core/groups")
            {
                Content = JsonContent.Create(new { name = "Nowa aktywna grupa" })
            };
            UseToken(request, oldTeacherToken);
            var response = await Client.SendAsync(request);

            (await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden)).Title().ShouldBe("Groups.TeacherOnly");
        }

        [Fact]
        public async Task Grant_ToAStudentInAnActiveGroup_ShouldBeRefusedButArchivedGroupsDoNotCount()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("jkowalski", Role.Teacher);
            var student = await AddUserAsync("kwojcik");
            var active = await AddGroupAsync(teacher, "Algorytmy");
            var archived = await AddGroupAsync(teacher, "Archiwum 2025", DateTimeOffset.UtcNow);
            await AddGroupMemberAsync(active, student);
            await AddGroupMemberAsync(archived, student);

            var refused = await ChangeRoleAsync(admin, "kwojcik", "teacher");

            var problem = await refused.ShouldBeProblemAsync(HttpStatusCode.Conflict);
            problem.Title().ShouldBe("Users.StudentInActiveGroups");
            problem.GetProperty("detail").GetString()!.ShouldStartWith("The student is still a member of 1 active group(s).");
            (await StoredUserAsync(student.Id)).Role.ShouldBe(Role.Student);

            (await SendAsAsync(teacher, HttpMethod.Delete, $"/api/core/groups/{active.Id}/students/{student.Id}"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);

            (await ChangeRoleAsync(admin, "kwojcik", "teacher")).StatusCode.ShouldBe(HttpStatusCode.OK);
            (await StoredUserAsync(student.Id)).Role.ShouldBe(Role.Teacher);
        }

        [Theory]
        [InlineData("teacher")]
        [InlineData("student")]
        public async Task Change_OfAnAdmin_ShouldBeRefusedAndKeepTheAdminRole(string role)
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var otherAdmin = await AddUserAsync("drugiadmin", Role.Admin);

            var ownRole = await ChangeRoleAsync(admin, "admin", role);
            var otherRole = await ChangeRoleAsync(admin, "drugiadmin", role);

            (await ownRole.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Users.AdminRoleLocked");
            (await otherRole.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Users.AdminRoleLocked");
            (await StoredUserAsync(admin.Id)).Role.ShouldBe(Role.Admin);
            (await StoredUserAsync(otherAdmin.Id)).Role.ShouldBe(Role.Admin);
        }

        [Theory]
        [InlineData("admin")]
        [InlineData("dyrektor")]
        [InlineData("")]
        public async Task Change_ToARoleOtherThanTeacherOrStudent_ShouldReturnValidationProblem(string role)
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var student = await AddUserAsync("kwojcik");

            var response = await ChangeRoleAsync(admin, "kwojcik", role);

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").GetProperty("Role")[0].GetString()
                .ShouldBe("Role must be \"teacher\" or \"student\".");
            (await StoredUserAsync(student.Id)).Role.ShouldBe(Role.Student);
        }

        [Fact]
        public async Task Change_WithoutRoleField_ShouldReturnValidationProblem()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            await AddUserAsync("kwojcik");

            var response = await SendAsAsync(admin, HttpMethod.Put, RoleUrl("kwojcik"), new { });

            await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
        }

        [Fact]
        public async Task Change_ShouldFindTheLoginInAnyLetterCaseAndAllowTheSameRoleAgain()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("jkowalski", Role.Teacher);
            await AddGroupAsync(teacher, "Aktywna grupa");

            var response = await ChangeRoleAsync(admin, "JKowalski", "TEACHER");

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await response.Content.ReadFromJsonAsync<UserAccountResponse>())!.Login.ShouldBe("jkowalski");
        }

        [Fact]
        public async Task Change_OfAMissingOrDeletedAccount_ShouldReturnNotFoundProblem()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var deleted = await AddUserAsync("kwojcik");
            await SoftDeleteAsync(deleted);

            var missing = await ChangeRoleAsync(admin, "nieznany", "teacher");
            var gone = await ChangeRoleAsync(admin, "kwojcik", "teacher");

            (await missing.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Users.NotFound");
            (await gone.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Users.NotFound");
        }

        [Theory]
        [InlineData(Role.Teacher)]
        [InlineData(Role.Student)]
        public async Task Change_WhenCallerIsNotAnAdmin_ShouldReturnForbiddenProblem(Role role)
        {
            var caller = await AddUserAsync("someone", role);
            var student = await AddUserAsync("kwojcik");

            var response = await ChangeRoleAsync(caller, "kwojcik", "teacher");

            await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden);
            (await StoredUserAsync(student.Id)).Role.ShouldBe(Role.Student);
        }

        [Fact]
        public async Task Change_WithoutToken_ShouldReturnUnauthorizedProblem()
        {
            var response = await Client.PutAsJsonAsync(RoleUrl("kwojcik"), new { role = "teacher" });

            await response.ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }

        [Fact]
        public async Task Grant_ShouldReachTheUsersTokenOnTheNextRefresh()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            // pzielinski is in the fake LDAP directory, so the real login endpoint issues the first token.
            await AddUserAsync("pzielinski");
            var session = new SessionClient(Fixture.Factory.CreateClient(
                new WebApplicationFactoryClientOptions { HandleCookies = false }));
            var (studentToken, refreshCookie) = await session.LoginAsync("pzielinski");
            new JsonWebToken(studentToken).GetClaim("role").Value.ShouldBe("student");

            (await ChangeRoleAsync(admin, "pzielinski", "teacher")).StatusCode.ShouldBe(HttpStatusCode.OK);
            var refreshed = await session.RefreshAsync(refreshCookie);

            refreshed.StatusCode.ShouldBe(HttpStatusCode.OK);
            var body = (await refreshed.Content.ReadFromJsonAsync<AuthResponse>())!;
            body.User.Role.ShouldBe("teacher");
            new JsonWebToken(body.AccessToken).GetClaim("role").Value.ShouldBe("teacher");
        }

        private Task<HttpResponseMessage> ChangeRoleAsync(User caller, string login, string role)
        {
            return SendAsAsync(caller, HttpMethod.Put, RoleUrl(login), new { role });
        }

        private static string RoleUrl(string login)
        {
            return $"/api/core/admin/users/{login}/role";
        }

        private async Task<User> StoredUserAsync(Guid userId)
        {
            using var scope = CreateScope();

            return (await scope.ServiceProvider.GetRequiredService<IUserRepository>().GetByIdAsync(userId))!;
        }
    }
}
