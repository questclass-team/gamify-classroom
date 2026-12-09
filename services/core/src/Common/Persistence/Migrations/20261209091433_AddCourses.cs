using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace QuestClass.Core.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCourses : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "course_announcements",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    group_id = table.Column<Guid>(type: "uuid", nullable: false),
                    author_id = table.Column<Guid>(type: "uuid", nullable: false),
                    title = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    body = table.Column<string>(type: "character varying(5000)", maxLength: 5000, nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_course_announcements", x => x.id);
                    table.CheckConstraint("ck_course_announcements_body_not_blank", "btrim(body) <> ''");
                    table.CheckConstraint("ck_course_announcements_title_not_blank", "btrim(title) <> ''");
                    table.ForeignKey(
                        name: "fk_course_announcements_groups_group_id",
                        column: x => x.group_id,
                        principalSchema: "core",
                        principalTable: "groups",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_course_announcements_users_author_id",
                        column: x => x.author_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "course_sections",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    group_id = table.Column<Guid>(type: "uuid", nullable: false),
                    title = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    summary = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_course_sections", x => x.id);
                    table.CheckConstraint("ck_course_sections_title_not_blank", "btrim(title) <> ''");
                    table.ForeignKey(
                        name: "fk_course_sections_groups_group_id",
                        column: x => x.group_id,
                        principalSchema: "core",
                        principalTable: "groups",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "courses",
                schema: "core",
                columns: table => new
                {
                    group_id = table.Column<Guid>(type: "uuid", nullable: false),
                    about = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    code = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    starts_on = table.Column<DateOnly>(type: "date", nullable: true),
                    ends_on = table.Column<DateOnly>(type: "date", nullable: true),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    breaks = table.Column<string>(type: "jsonb", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_courses", x => x.group_id);
                    table.CheckConstraint("ck_courses_term", "(starts_on IS NULL) = (ends_on IS NULL) AND (ends_on IS NULL OR ends_on >= starts_on)");
                    table.ForeignKey(
                        name: "fk_courses_groups_group_id",
                        column: x => x.group_id,
                        principalSchema: "core",
                        principalTable: "groups",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "course_activities",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    section_id = table.Column<Guid>(type: "uuid", nullable: false),
                    kind = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    title = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    summary = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    hidden = table.Column<bool>(type: "boolean", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    body = table.Column<string>(type: "character varying(20000)", maxLength: 20000, nullable: true),
                    url = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    starts_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ends_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    place = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_course_activities", x => x.id);
                    table.CheckConstraint("ck_course_activities_kind", "kind IN ('page', 'link', 'file', 'meeting')");
                    table.CheckConstraint("ck_course_activities_meeting_end", "ends_at IS NULL OR (starts_at IS NOT NULL AND ends_at >= starts_at)");
                    table.CheckConstraint("ck_course_activities_title_not_blank", "btrim(title) <> ''");
                    table.ForeignKey(
                        name: "fk_course_activities_course_sections_section_id",
                        column: x => x.section_id,
                        principalSchema: "core",
                        principalTable: "course_sections",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_course_activities_section_id_position",
                schema: "core",
                table: "course_activities",
                columns: new[] { "section_id", "position" });

            migrationBuilder.CreateIndex(
                name: "ix_course_announcements_author_id",
                schema: "core",
                table: "course_announcements",
                column: "author_id");

            migrationBuilder.CreateIndex(
                name: "ix_course_announcements_group_id_created_at",
                schema: "core",
                table: "course_announcements",
                columns: new[] { "group_id", "created_at" });

            migrationBuilder.CreateIndex(
                name: "ix_course_sections_group_id_position",
                schema: "core",
                table: "course_sections",
                columns: new[] { "group_id", "position" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "course_activities",
                schema: "core");

            migrationBuilder.DropTable(
                name: "course_announcements",
                schema: "core");

            migrationBuilder.DropTable(
                name: "courses",
                schema: "core");

            migrationBuilder.DropTable(
                name: "course_sections",
                schema: "core");
        }
    }
}
