/**
 * LPS Contact Language — column injection and edit save helper.
 *
 * Loaded from contacts / generaldemographics LPSContactLang content.footer fragments.
 * Injects U_PERSON_LPS columns into #studentContactsTable on stock Contacts and
 * General Demographics (LPSGDC clone of the same table).
 */
(function (window) {
  "use strict";

  var EXTENSIONS_QUERY_PARAM = "extensions=U_PERSON_LPS";
  var TABLE_ID = "studentContactsTable";
  var EMPTY_DISPLAY = "—";
  var COLUMN_HEADERS = [
    "Interpreter Required",
    "Written Language 1",
    "Written Language 2",
    "Notification Language 1",
    "Notification Language 2",
  ];

  var bootstrapDone = false;
  var refetchTriggered = false;
  var observer = null;

  function toArray(value) {
    if (!value) {
      return [];
    }
    return Array.isArray(value) ? value : [value];
  }

  function formatBooleanDisplay(value) {
    if (value === null || value === undefined || value === "") {
      return "";
    }
    var normalized = String(value).toLowerCase();
    if (normalized === "1" || normalized === "true" || normalized === "yes") {
      return "Yes";
    }
    if (normalized === "0" || normalized === "false" || normalized === "no") {
      return "No";
    }
    return "";
  }

  function displayValue(value) {
    return value ? value : EMPTY_DISPLAY;
  }

  function getExtensionFromContact(contact) {
    var extension = {
      interpreterRequired: "",
      writtenLanguage1: "",
      writtenLanguage2: "",
      notificationLanguage1: "",
      notificationLanguage2: "",
    };

    if (!contact) {
      return extension;
    }

    var extensionData = contact._extension_data;
    if (!extensionData || !extensionData._table_extension) {
      return extension;
    }

    var tables = toArray(extensionData._table_extension);
    var personExtension = null;
    for (var i = 0; i < tables.length; i++) {
      if (String(tables[i].name || "").toUpperCase() === "U_PERSON_LPS") {
        personExtension = tables[i];
        break;
      }
    }

    if (!personExtension || !personExtension._field) {
      return extension;
    }

    var fields = toArray(personExtension._field);
    for (var j = 0; j < fields.length; j++) {
      var field = fields[j];
      var fieldName = String(field.name || "").toUpperCase();
      var fieldValue = field.value || "";

      if (fieldName === "INTERPRETERREQUIRED") {
        extension.interpreterRequired = formatBooleanDisplay(fieldValue);
      } else if (fieldName === "WRITTENLANGUAGE1") {
        extension.writtenLanguage1 = fieldValue;
      } else if (fieldName === "WRITTENLANGUAGE2") {
        extension.writtenLanguage2 = fieldValue;
      } else if (fieldName === "NOTIFICATIONLANGUAGE1") {
        extension.notificationLanguage1 = fieldValue;
      } else if (fieldName === "NOTIFICATIONLANGUAGE2") {
        extension.notificationLanguage2 = fieldValue;
      }
    }

    return extension;
  }

  function getControllerElement() {
    return document.querySelector(
      '[data-ng-controller="studentPageContactsController"]',
    );
  }

  function getStudentPageScope() {
    if (typeof window._scope !== "undefined" && window._scope) {
      return window._scope;
    }
    var el = getControllerElement();
    if (!el || !window.angular) {
      return null;
    }
    return window.angular.element(el).scope() || null;
  }

  function getContactsService() {
    var el = getControllerElement();
    if (!el || !window.angular) {
      return null;
    }
    try {
      return window.angular.element(el).injector().get("contactsService");
    } catch (e) {
      return null;
    }
  }

  function hasPersonLanguageExtension(contact) {
    var extensionData = contact && contact._extension_data;
    if (!extensionData || !extensionData._table_extension) {
      return false;
    }
    var tables = toArray(extensionData._table_extension);
    for (var i = 0; i < tables.length; i++) {
      if (String(tables[i].name || "").toUpperCase() === "U_PERSON_LPS") {
        return true;
      }
    }
    return false;
  }

  function contactsNeedExtensionRefetch(contacts) {
    if (!contacts || contacts.length === 0) {
      return false;
    }
    return !hasPersonLanguageExtension(contacts[0]);
  }

  function mergeExtensionData(targetContact, sourceContact) {
    if (!targetContact || !sourceContact || !sourceContact._extension_data) {
      return;
    }
    targetContact._extension_data = sourceContact._extension_data;
    if (
      typeof targetContact.initializeModel === "function" &&
      targetContact.tableNameMap
    ) {
      targetContact.initializeModel(targetContact.tableNameMap);
    }
  }

  function bootstrapExtensions() {
    var scope = getStudentPageScope();
    if (!scope) {
      return;
    }

    if (scope.extensionsQueryParam !== EXTENSIONS_QUERY_PARAM) {
      scope.extensionsQueryParam = EXTENSIONS_QUERY_PARAM;

      if (
        !refetchTriggered &&
        scope.context &&
        scope.context.contacts &&
        scope.context.contacts.length > 0 &&
        contactsNeedExtensionRefetch(scope.context.contacts) &&
        typeof scope.init === "function"
      ) {
        refetchTriggered = true;
        scope.init();
      }

      if (scope.$root && !scope.$$phase) {
        scope.$applyAsync();
      }
    }

    bootstrapDone = true;
    startColumnInjection();
  }

  function injectHeaders(table) {
    var headerRow = table.querySelector("tr");
    if (
      !headerRow ||
      headerRow.querySelector('[data-lps-contact-lang="header"]')
    ) {
      return;
    }

    var headers = headerRow.querySelectorAll("th");
    if (headers.length === 0) {
      return;
    }

    var lastHeader = headers[headers.length - 1];
    COLUMN_HEADERS.forEach(function (label) {
      var th = document.createElement("th");
      th.setAttribute("data-lps-contact-lang", "header");
      th.textContent = label;
      headerRow.insertBefore(th, lastHeader);
    });
  }

  /**
   * Resolve contact ID from the row. Stock Contacts uses a hidden input;
   * LPSGDC Demographics omits that input — fall back to the edit-link href.
   */
  function getContactIdFromRow(row) {
    var input = row.querySelector('input[id^="contactid-"]');
    if (input && input.value) {
      return input.value;
    }

    var link = row.querySelector('a[href*="contactid="]');
    if (!link) {
      return null;
    }

    var match = String(link.getAttribute("href") || "").match(
      /contactid=(\d+)/i,
    );
    return match ? match[1] : null;
  }

  function findContactById(scope, contactId) {
    if (!scope || !scope.context || !scope.context.contacts || !contactId) {
      return null;
    }
    var id = parseInt(contactId, 10);
    for (var i = 0; i < scope.context.contacts.length; i++) {
      if (scope.context.contacts[i].contactId === id) {
        return scope.context.contacts[i];
      }
    }
    return null;
  }

  function injectRowCells(row, contact) {
    if (row.querySelector('[data-lps-contact-lang="cell"]')) {
      return;
    }

    var ext = getExtensionFromContact(contact);
    var values = [
      displayValue(ext.interpreterRequired),
      displayValue(ext.writtenLanguage1),
      displayValue(ext.writtenLanguage2),
      displayValue(ext.notificationLanguage1),
      displayValue(ext.notificationLanguage2),
    ];

    var cells = row.querySelectorAll("td");
    if (cells.length === 0) {
      return;
    }

    var lastCell = cells[cells.length - 1];
    values.forEach(function (text) {
      var td = document.createElement("td");
      td.setAttribute("data-lps-contact-lang", "cell");
      td.className = "nowrap left";
      td.textContent = text;
      row.insertBefore(td, lastCell);
    });
  }

  function injectColumns() {
    var table = document.getElementById(TABLE_ID);
    if (!table) {
      return;
    }

    injectHeaders(table);

    var scope = getStudentPageScope();
    var rows = table.querySelectorAll("tr");
    for (var i = 1; i < rows.length; i++) {
      var row = rows[i];
      var contactId = getContactIdFromRow(row);
      if (!contactId) {
        continue;
      }
      var contact = findContactById(scope, contactId);
      if (contact) {
        injectRowCells(row, contact);
      }
    }
  }

  function startColumnInjection() {
    var table = document.getElementById(TABLE_ID);
    if (!table) {
      window.setTimeout(startColumnInjection, 200);
      return;
    }

    injectColumns();

    if (observer) {
      return;
    }

    observer = new window.MutationObserver(function () {
      injectColumns();
    });
    observer.observe(table, { childList: true, subtree: true });
  }

  function refreshContactExtensionData(contactId) {
    var scope = getStudentPageScope();
    var contactsService = getContactsService();
    if (!scope || !contactsService || !contactId) {
      return Promise.reject(new Error("Unable to refresh contact data."));
    }

    return contactsService
      .getContactByContactId(contactId, EXTENSIONS_QUERY_PARAM)
      .then(function (retrievedContact) {
        var contacts = scope.context && scope.context.contacts;
        if (contacts) {
          for (var i = 0; i < contacts.length; i++) {
            if (contacts[i].contactId === contactId) {
              mergeExtensionData(contacts[i], retrievedContact);
              break;
            }
          }
        }

        if (
          scope.context &&
          scope.context.currentContact &&
          scope.context.currentContact.contactId === contactId
        ) {
          mergeExtensionData(scope.context.currentContact, retrievedContact);
        }

        scope.$applyAsync();
        injectColumns();
        return retrievedContact;
      });
  }

  function saveLanguageFields() {
    var scope = getStudentPageScope();
    if (!scope || !scope.context || !scope.context.currentContact) {
      window.alert(
        "No contact selected. Open a contact in the edit drawer first.",
      );
      return;
    }

    var contact = scope.context.currentContact;
    var contactsService = getContactsService();
    if (!contactsService) {
      window.alert("Contacts service is unavailable.");
      return;
    }

    if (typeof window.loadingDialog === "function") {
      window.loadingDialog();
    }

    contactsService
      .updateContact(contact)
      .then(function () {
        return refreshContactExtensionData(contact.contactId);
      })
      .then(
        function () {
          if (typeof window.closeLoading === "function") {
            window.closeLoading();
          }
          if (typeof scope.setSuccessMsg === "function") {
            scope.setSuccessMsg(
              ["Contact language saved successfully."],
              5,
              true,
            );
          }
        },
        function (error) {
          if (typeof window.closeLoading === "function") {
            window.closeLoading();
          }
          window.alert("Failed to save contact language.");
          if (window.console && window.console.error) {
            window.console.error(error);
          }
        },
      );
  }

  window.LPSContactLang = {
    saveLanguageFields: saveLanguageFields,
    getExtensionFromContact: getExtensionFromContact,
  };

  var bootstrapInterval = window.setInterval(function () {
    bootstrapExtensions();
    if (bootstrapDone) {
      window.clearInterval(bootstrapInterval);
    }
  }, 100);

  window.setTimeout(function () {
    window.clearInterval(bootstrapInterval);
  }, 30000);
})(window);
